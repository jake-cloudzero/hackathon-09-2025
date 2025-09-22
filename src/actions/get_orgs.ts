"use server";

import { executeQuery } from "@/utils/snowflake";

export async function getOrganizations(): Promise<any[]> {
	console.log("FETCHING");
	const res = await executeQuery("SELECT * FROM organizations");
	return res;
}
