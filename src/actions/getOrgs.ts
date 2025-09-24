"use server";

import { Organization } from "@/types/organization";
import { snowflakeOrgIDToNormal } from "@/lib/organization";
import { snowflakeClient } from "@/lib/snowflake";

export async function getOrganizations(): Promise<Organization[]> {
	// get all the node history tables
	const nhQuery = `
		SELECT
			TABLE_NAME
		FROM ${process.env.SNOWFLAKE_DATABASE!}.INFORMATION_SCHEMA.TABLES
		WHERE 1=1
			AND TABLE_SCHEMA = 'CZ_PROMETHEUS_EXTERNAL'
			AND TABLE_NAME LIKE '%_NODE_HISTORY'
	`;
	const nhTables = await snowflakeClient.executeQuery(nhQuery);
	const tableNames: string[] = nhTables.map((item) => item.TABLE_NAME);

	// build the union sql
	const unionParts = tableNames.map((tbl) => {
		// build the org id from the table name
		const orgId = snowflakeOrgIDToNormal(tbl.split("_NODE_HISTORY")[0]);
		return `
			SELECT
				'${orgId}' AS organization_id
				, cloud_local_id
				, cluster_name
				, cloud_region as region
			FROM ${process.env.SNOWFLAKE_DATABASE!}.CZ_PROMETHEUS_EXTERNAL."${tbl}"
			WHERE 1=1
				AND min_usage_date >= '2025-09-01 00:00:00'::TIMESTAMP_TZ
		`;
	});

	const unionSQL = unionParts.join("\nUNION ALL\n");

	const query = `
		WITH node_history_union AS (
		${unionSQL}
		)
		SELECT
			o.name,
			o.organization_id,
			COUNT(DISTINCT nh.cluster_name) AS cluster_count
		FROM ${process.env.SNOWFLAKE_DATABASE!}.PUBLIC.organizations o
		JOIN node_history_union nh
			ON o.organization_id = nh.organization_id
		GROUP BY o.name, o.organization_id
		ORDER BY cluster_count DESC
  `;

	const res = await snowflakeClient.executeQuery(query);
	const orgs = res as Organization[];
	return orgs;
}
