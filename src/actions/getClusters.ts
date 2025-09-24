"use server";

import { Organization } from "@/types/organization";
import { K8sCluster } from "@/types/k8s";
import { orgIdToSnowflake } from "@/lib/organization";
import { snowflakeClient } from "@/lib/snowflake";

export async function getClusters(orgID: string): Promise<K8sCluster[]> {
	const snowflakeOrgID = orgIdToSnowflake(orgID);
	const query = `
        SELECT
            cloud_account_id
            , cluster_name
            , cloud_region as region
            , cloud_provider
            , count(*) as node_count
        FROM ${process.env
			.SNOWFLAKE_DATABASE!}.CZ_PROMETHEUS_EXTERNAL."${snowflakeOrgID}_NODE_HISTORY"
        WHERE 1=1
            AND min_usage_date >= '2025-09-01 00:00:00'::TIMESTAMP_TZ
        GROUP BY cloud_account_id, cluster_name, region, cloud_provider
    `;

	const res = await snowflakeClient.executeQuery(query);
	const clusters = res as K8sCluster[];

	// sort based on cloud account id
	clusters.sort((a, b) =>
		a.CLOUD_ACCOUNT_ID.localeCompare(b.CLOUD_ACCOUNT_ID, undefined, {
			sensitivity: "base",
		})
	);
	return clusters;
}
