// DEMO ONLY — Smart Diff showcase. Intentionally contains review findings.
interface Db {
  query(sql: string): Promise<any[]>;
}

export async function listUsers(db: Db, search: string) {
  // SQL built by string concatenation from user input
  const users = await db.query(`SELECT * FROM users WHERE name LIKE '%${search}%'`);

  const result = [];
  for (const u of users) {
    // N+1: one query per user
    const posts = await db.query(`SELECT * FROM posts WHERE user_id = ${u.id}`);
    result.push({ ...u, posts });
  }
  return result;
}

export async function deleteUser(db: Db, id: string) {
  // No authorization check before a destructive operation
  await db.query(`DELETE FROM users WHERE id = ${id}`);
}
