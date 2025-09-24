"use server";

import { K8sCluster, K8sNode } from "@/types/k8s";
import { orgIdToSnowflake } from "@/lib/organization";
import { snowflakeClient } from "@/lib/snowflake";

export async function getNodes(
	orgID: string,
	cluster: K8sCluster
): Promise<K8sNode[]> {
	const snowflakeOrgID = orgIdToSnowflake(orgID);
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
        FROM ${process.env
			.SNOWFLAKE_DATABASE!}.CZ_PROMETHEUS_EXTERNAL."${snowflakeOrgID}_NODE_HISTORY" nh
        JOIN ${process.env
			.SNOWFLAKE_DATABASE!}.CZ_PROMETHEUS_EXTERNAL."${snowflakeOrgID}_POD_HISTORY" ph
            ON 1=1
            AND nh.cloud_account_id = ph.cloud_account_id
            AND nh.cluster_name = ph.cluster_name
            AND nh.node_name = ph.node_name
        WHERE 1=1
            AND nh.cloud_account_id = '${cluster.CLOUD_ACCOUNT_ID}'
            AND nh.cluster_name = '${cluster.CLUSTER_NAME}'
            AND nh.cloud_region = '${cluster.REGION}'
            AND nh.min_usage_date >= '2025-09-01 00:00:00'::TIMESTAMP_TZ
            AND ph.min_usage_date >= '2025-09-01 00:00:00'::TIMESTAMP_TZ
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
