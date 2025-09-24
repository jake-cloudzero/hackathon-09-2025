"use server";

import { K8sCluster } from "@/types/k8s";
import { getOrgIDSnowflake } from "@/utils/organization";
import { snowflakeClient } from "@/utils/snowflake";

export async function getClusters(): Promise<K8sCluster[]> {
	const query = `
        SELECT
            cloud_account_id
            , cluster_name
            , cloud_region as region
            , cloud_provider
            , count(*) as node_count
        FROM ALFA_BILLING.CZ_PROMETHEUS_EXTERNAL."${getOrgIDSnowflake()}_NODE_HISTORY"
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
