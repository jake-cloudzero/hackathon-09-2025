"use server";

import { K8sCluster, K8sNode } from "@/types/k8s";
import { getOrgIDSnowflake } from "@/utils/organization";
import { snowflakeClient } from "@/utils/snowflake";

export async function getNodes(cluster: K8sCluster): Promise<K8sNode[]> {
	const query = `
        SELECT
            nh.cloud_account_id
            , nh.cluster_name
            , nh.node_name
            , nh.instance_type
            , nh.cloud_local_id
            , nh.cloud_region AS region
            , nh.cloud_provider
            , nh.node_cores
            , nh.node_memory
            , COUNT(ph.*) AS pod_count
        FROM ALFA_BILLING.CZ_PROMETHEUS_EXTERNAL."${getOrgIDSnowflake()}_NODE_HISTORY" nh
        JOIN ALFA_BILLING.CZ_PROMETHEUS_EXTERNAL."${getOrgIDSnowflake()}_POD_HISTORY" ph
            ON 1=1
            AND nh.cloud_account_id = ph.cloud_account_id
            AND nh.cluster_name = ph.cluster_name
            AND nh.node_name = ph.node_name
        WHERE 1=1
            AND nh.cloud_account_id = '${cluster.CLOUD_ACCOUNT_ID}'
            AND nh.cluster_name = '${cluster.CLUSTER_NAME}'
            AND nh.cloud_region = '${cluster.REGION}'
        GROUP BY
            nh.cloud_account_id
            , nh.cluster_name
            , nh.node_name
            , nh.instance_type
            , nh.cloud_local_id
            , nh.cloud_region
            , nh.cloud_provider
            , nh.node_cores
            , nh.node_memory
    `;

	const res = await snowflakeClient.executeQuery(query);
	const nodes = res as K8sNode[];

	// sort
	// todo

	return nodes;
}
