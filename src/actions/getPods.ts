"use server";

import { K8sNode, K8sPod } from "@/types/k8s";
import { getOrgIDSnowflake } from "@/utils/organization";
import { snowflakeClient } from "@/utils/snowflake";

export async function getPods(node: K8sNode): Promise<K8sPod[]> {
	const query = `
        SELECT
            cloud_account_id
            , cluster_name
            , node_name
            , workload_type
            , namespace
            , pod_name
            , kubernetes_pod_name
            , kubernetes_pod_id
        FROM ALFA_BILLING.CZ_PROMETHEUS_EXTERNAL."${getOrgIDSnowflake()}_POD_HISTORY"
        WHERE 1=1
            AND cloud_account_id = '${node.CLOUD_ACCOUNT_ID}'
            AND cluster_name = '${node.CLUSTER_NAME}'
            AND node_name = '${node.NODE_NAME}'
    `;

	const res = await snowflakeClient.executeQuery(query);
	const pods = res as K8sPod[];

	// sort
	// todo

	return pods;
}
