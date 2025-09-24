export type K8sCluster = {
	CLOUD_ACCOUNT_ID: string;
	CLUSTER_NAME: string;
	REGION: string;
	CLOUD_PROVIDER: string;
	NODE_COUNT: number;
};

export type K8sNode = {
	CLOUD_ACCOUNT_ID: string;
	CLUSTER_NAME: string;
	NODE_NAME: string;
	INSTANCE_TYPE: string;
	CLOUD_LOCAL_ID: string;
	REGION: string;
	CLOUD_PROVIDER: string;
	NODE_CORES: number;
	NODE_MEMORY: number;
	POD_COUNT: number;
};

export type K8sPod = {
	CLOUD_ACCOUNT_ID: string;
	CLUSTER_NAME: string;
	NODE_NAME: string;
	WORKLOAD_TYPE: string;
	NAMESPACE: string;
	POD_NAME: string;
	KUBERNETES_POD_NAME: string;
	KUBERNETES_POD_ID: string;
};
