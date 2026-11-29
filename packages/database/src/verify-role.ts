import { Pool } from 'pg';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required');
const pool = new Pool({ connectionString: url, max: 1 });
try {
  const result = await pool.query(`
    SELECT current_user AS role_name,
           rolsuper AS is_superuser,
           rolcreatedb AS can_create_db,
            rolcreaterole AS can_create_role,
            rolbypassrls AS bypasses_rls,
            pg_has_role(current_user, 'schoolos_app', 'MEMBER') AS member_of_app_role
       FROM pg_roles
      WHERE rolname = current_user
  `);
  const role = result.rows[0];
  if (!role) throw new Error('Unable to resolve current database role');
  const violations = Object.entries({
    superuser: role.is_superuser,
    create_database: role.can_create_db,
    create_role: role.can_create_role,
    bypass_rls: role.bypasses_rls,
    missing_schoolos_app_membership: !role.member_of_app_role,
  }).filter(([, value]) => value === true).map(([key]) => key);
  if (violations.length) throw new Error(`Runtime role is over-privileged: ${violations.join(', ')}`);
  process.stdout.write(`Runtime role least-privilege check passed: ${role.role_name}\n`);
} finally {
  await pool.end();
}
