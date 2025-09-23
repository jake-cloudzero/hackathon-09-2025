"use client";

import { getClusters, K8sCluster } from "@/actions/getClusters";
import { useQuery } from "@tanstack/react-query";

export default function IndexClient() {
	const response = useQuery({
		queryKey: ["clusters"],
		queryFn: getClusters,
	});

	if (response.isLoading || response.isFetching) {
		return <div className="">LOADING</div>;
	}

	if (response.error) {
		return (
			<div className="">There was an issue: {response.error as any}</div>
		);
	}

	if (response.data === undefined) {
		return (
			<div className="">There was an unknown issue fetching the data</div>
		);
	}

	const clusters: K8sCluster[] = response.data;

	return (
		<div className="p-8">
			<ul>
				{clusters.map((item) => (
					<li className="p-4" key={item.CLUSTER_NAME}>
						<span>
							{item.CLUSTER_NAME}: {item.NUM_NODES}
						</span>
					</li>
				))}
			</ul>
		</div>
	);
}
