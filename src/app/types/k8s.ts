export type K8sCluster = {
	CLOUD_ACCOUNT_ID: string;
	CLUSTER_NAME: string;
	REGION: string;
	NODE_COUNT: number;
};

export type K8sNode = {
	NODE_NAME: string;
	INSTANCE_TYPE: string;
	CLOUD_LOCAL_ID: string;
	NODE_CORES: number;
	NODE_MEMORY: number;
	POD_COUNT: number;
};

export type K8sPod = {
	KUBERNETES_POD_ID: string;
	KUBERNETES_POD_NAME: string;
	POD_NAME: string;
	NAMESPACE: string;
	WORKLOAD_TYPE: string;
};
