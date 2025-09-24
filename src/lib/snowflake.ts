import snowflake from "snowflake-sdk";

type SnowflakeConnection = snowflake.Connection | null;

class SnowflakeClient {
	private connection: SnowflakeConnection = null;
	private connecting: Promise<snowflake.Connection> | null = null;

	private getConfig() {
		return {
			account: process.env.SNOWFLAKE_ACCOUNT!,
			username: process.env.SNOWFLAKE_USERNAME!,
			password: process.env.SNOWFLAKE_PASSWORD!,
			database: process.env.SNOWFLAKE_DATABASE!,
		};
	}

	private async connect(): Promise<snowflake.Connection> {
		// If already connecting, await that in-flight connection.
		if (this.connecting) return this.connecting;

		this.connection = snowflake.createConnection(this.getConfig());

		this.connecting = new Promise<snowflake.Connection>(
			(resolve, reject) => {
				this.connection!.connect((err, conn) => {
					this.connecting = null;
					if (err) {
						this.connection = null;
						reject(
							new Error(
								`Failed to connect to Snowflake: ${err.message}`
							)
						);
					} else {
						resolve(conn);
					}
				});
			}
		);

		return this.connecting;
	}

	private async getConnection(): Promise<snowflake.Connection> {
		if (!this.connection) {
			return this.connect();
		}

		// Ping the connection to check if it's still alive.
		try {
			await new Promise<void>((resolve, reject) => {
				this.connection!.execute({
					sqlText: "SELECT 1",
					complete: (err) => {
						if (err) reject(err);
						else resolve();
					},
				});
			});
			return this.connection!;
		} catch (err) {
			// Reconnect if stale
			this.connection = null;
			return this.connect();
		}
	}

	async executeQuery<T = any>(sql: string): Promise<T[]> {
		const conn = await this.getConnection();
		return new Promise<T[]>((resolve, reject) => {
			conn.execute({
				sqlText: sql,
				complete: (err, _stmt, rows) => {
					if (err) {
						reject(err);
					} else {
						resolve(rows || []);
					}
				},
			});
		});
	}
}

// Export a singleton client
export const snowflakeClient = new SnowflakeClient();
