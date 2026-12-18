import 'dotenv/config';
import postgres from 'postgres';

// One shared client. Squad's tables are read-only source data in `public`;
// everything this project derives lives in the `matching` schema.
export const sql = postgres(process.env.DATABASE_URL ?? 'postgresql://localhost:5432/squad', {
  max: 5,
  idle_timeout: 20,
});
