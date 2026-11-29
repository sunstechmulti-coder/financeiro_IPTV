import assert from 'node:assert/strict'
import test from 'node:test'
import { PGlite } from '@electric-sql/pglite'

// Synthetic database reproducing the existing production authorization model.
// No project keys, network connection, or production writes.
const admin = '00000000-0000-4000-8000-000000000001'
const ordinary = '00000000-0000-4000-8000-000000000002'
const activeAdmin = '00000000-0000-4000-8000-000000000003'
const schema = `
  CREATE ROLE authenticated NOLOGIN;
  CREATE SCHEMA auth;
  CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT (NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
  $$;
  GRANT USAGE ON SCHEMA auth TO authenticated;
  CREATE TABLE public.user_profiles (id uuid PRIMARY KEY, role text, is_active boolean);
  CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND role = 'admin' AND is_active = true)
      OR EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND email = 'admin1@sunstech.com')
  $$;
  CREATE TABLE public.transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
    date date NOT NULL, type text NOT NULL, description text NOT NULL, amount numeric(12,2) NOT NULL,
    server_id uuid, credits_delta numeric, unit_cost_snapshot numeric, cost_snapshot numeric, profit_snapshot numeric,
    activity text CHECK (activity IN ('iptv','printing_3d')), printing_details jsonb,
    CONSTRAINT transactions_printing_3d_without_credits_check CHECK (activity IS DISTINCT FROM 'printing_3d' OR (server_id IS NULL AND COALESCE(credits_delta,0)=0)),
    CONSTRAINT transactions_printing_details_check CHECK (printing_details IS NULL OR (activity IS NOT DISTINCT FROM 'printing_3d' AND jsonb_typeof(printing_details)='object'))
  );
  ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
  CREATE POLICY own_select ON public.transactions FOR SELECT USING (auth.uid()=user_id);
  CREATE POLICY own_insert ON public.transactions FOR INSERT WITH CHECK (auth.uid()=user_id);
  CREATE POLICY own_update ON public.transactions FOR UPDATE USING (auth.uid()=user_id);
  CREATE POLICY own_delete ON public.transactions FOR DELETE USING (auth.uid()=user_id);
  CREATE POLICY transactions_activity_admin_guard ON public.transactions AS RESTRICTIVE FOR ALL TO authenticated
    USING (user_id=(SELECT auth.uid()) AND (activity IS DISTINCT FROM 'printing_3d' OR (SELECT public.is_admin())))
    WITH CHECK (user_id=(SELECT auth.uid()) AND (activity IS DISTINCT FROM 'printing_3d' OR (SELECT public.is_admin())));
  GRANT SELECT,INSERT,UPDATE,DELETE ON public.transactions TO authenticated;
  INSERT INTO auth.users VALUES ('${admin}','admin1@sunstech.com'),('${ordinary}','user@example.test'),('${activeAdmin}','other-admin@example.test');
  INSERT INTO public.user_profiles VALUES ('${ordinary}','user',true),('${activeAdmin}','admin',true);
  INSERT INTO public.transactions (user_id,date,type,description,amount,activity,credits_delta)
    VALUES ('${admin}','2026-03-31','income','Histórico antigo',30,NULL,-0.5),
      ('${admin}','2026-11-29','income','Venda 3D',40,'printing_3d',NULL),
      ('${ordinary}','2026-03-31','income','Histórico de usuário',30,NULL,-0.25);
`

test('o módulo opcional respeita as permissões existentes e conserva o histórico', async t => {
  const db = new PGlite()
  await db.exec(schema)
  async function asUser(id, action) {
    await db.exec('BEGIN')
    try {
      await db.query("SELECT set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: id, user_metadata: { role: 'admin', cashflow_printing_3d: true } })])
      await db.exec('SET LOCAL ROLE authenticated')
      return await action()
    } finally { await db.exec('ROLLBACK') }
  }
  const insert = (owner, extra = '') => db.query(`INSERT INTO public.transactions (user_id,date,type,description,amount,activity${extra ? ',credits_delta' : ''}) VALUES ($1,'2026-11-29','income','Peça',40,'printing_3d'${extra ? ','+extra : ''}) RETURNING id`, [owner])
  try {
    await t.test('admin vê seus lançamentos antigos e novos na mesma consulta', () => asUser(admin, async () => {
      const result = await db.query('SELECT activity,date,credits_delta FROM public.transactions ORDER BY date')
      assert.equal(result.rows.length, 2)
      assert.equal(result.rows[0].activity, null)
      assert.equal(Number(result.rows[0].credits_delta), -0.5)
    }))
    await t.test('usuário comum conserva seu histórico e não vê outras contas', () => asUser(ordinary, async () => {
      const result = await db.query('SELECT user_id,activity FROM public.transactions')
      assert.deepEqual(result.rows, [{ user_id: ordinary, activity: null }])
    }))
    await t.test('preferência ou metadata forjada não concede acesso de admin', async () => {
      await assert.rejects(asUser(ordinary, () => insert(ordinary)), { code: '42501' })
    })
    await t.test('admin principal pode criar 3D sem usar créditos', () => asUser(admin, async () => {
      assert.equal((await insert(admin)).rows.length, 1)
    }))
    await t.test('outro perfil admin ativo usa a mesma autorização do banco', () => asUser(activeAdmin, async () => {
      assert.equal((await insert(activeAdmin)).rows.length, 1)
    }))
    await t.test('nem admin pode criar em nome de outro perfil', async () => {
      await assert.rejects(asUser(admin, () => insert(ordinary)), { code: '42501' })
    })
    await t.test('o banco rejeita uma venda 3D que consuma créditos', async () => {
      await assert.rejects(asUser(admin, () => insert(admin, '-0.25')), { code: '23514' })
    })
    await t.test('edição antiga preserva data, atividade e crédito fracionado', () => asUser(ordinary, async () => {
      const result = await db.query("UPDATE public.transactions SET description='Corrigido' RETURNING date::text,activity,credits_delta")
      assert.deepEqual(result.rows, [{ date: '2026-03-31', activity: null, credits_delta: '-0.25' }])
    }))
  } finally { await db.close() }
})
