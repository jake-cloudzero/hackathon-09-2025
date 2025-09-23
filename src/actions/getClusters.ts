"use server";

import { getOrgIDSnowflake } from "@/utils/organization";
import { snowflakeClient } from "@/utils/snowflake";

export type K8sCluster = {
	CLUSTER_NAME: string;
	NUM_NODES: number;
};

export async function getClusters(): Promise<K8sCluster[]> {
	console.log("FETCHING");
	const query = `
        SELECT
            cluster_name
            , count(distinct node_name, cloud_account_id) as num_nodes
        FROM cz_prometheus_external."${getOrgIDSnowflake()}_NODE_HISTORY"
        GROUP BY cluster_name;
    `;

	const res: K8sCluster[] = await snowflakeClient.executeQuery(query);
	return res;
}
