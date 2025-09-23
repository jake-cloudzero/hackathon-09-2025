"use server";

import { snowflakeClient } from "@/utils/snowflake";

export async function getOrganizations(): Promise<any[]> {
	const query = `"SELECT * FROM organizations`;
	const res = await snowflakeClient.executeQuery(query);
	return res;
}
