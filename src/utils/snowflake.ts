import snowflake from "snowflake-sdk";

const conn = snowflake.createConnection({
  account: process.env.SNOWFLAKE_ACCOUNT!,
  username: process.env.SNOWFLAKE_USERNAME!,
  password: process.env.SNOWFLAKE_PASSWORD!,
  database: process.env.SNOWFLAKE_DATABASE!,
  schema: process.env.SNOWFLAKE_SCHEMA!,
});

await conn.connectAsync((err, conn) => {
  if (err !== undefined) {
    console.error("Failed to connect to Snowflake: " + err);
  }
});

export async function executeQuery(sql: string): Promise<any[]> {
  return new Promise((resolve, reject) => {
    conn.execute({
      sqlText: sql,
      complete: (err, stmt, rows) => {
        if (err || rows === undefined) {
          reject(err);
        } else {
          resolve(rows);
        }
      },
    });
  });
}
