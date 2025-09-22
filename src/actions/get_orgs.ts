"use server";

import { executeQuery } from "@/utils/snowflake";

export async function getOrganizations(): Promise<any[]> {
  const res = await executeQuery("SELECT * FROM organizations");
  return res;
}
