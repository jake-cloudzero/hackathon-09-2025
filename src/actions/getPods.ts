"use server";

import { K8sNode, K8sPod } from "@/types/k8s";
import { orgIdToSnowflake } from "@/lib/organization";
import { snowflakeClient } from "@/lib/snowflake";

export async function getPods(orgID: string, node: K8sNode): Promise<K8sPod[]> {
	const snowflakeOrgID = orgIdToSnowflake(orgID);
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
        FROM ${process.env
			.SNOWFLAKE_DATABASE!}.CZ_PROMETHEUS_EXTERNAL."${snowflakeOrgID}_POD_HISTORY"
        WHERE 1=1
            AND cloud_account_id = '${node.CLOUD_ACCOUNT_ID}'
            AND cluster_name = '${node.CLUSTER_NAME}'
            AND node_name = '${node.NODE_NAME}'
            AND min_usage_date >= '2025-09-01 00:00:00'::TIMESTAMP_TZ
    `;

	const res = await snowflakeClient.executeQuery(query);
	const pods = res as K8sPod[];

	// sort
	// todo

	return pods;
}
