"use client";

import { getClusters } from "@/actions/getClusters";
import { K8sCluster } from "@/types/k8s";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import K8sHierarchyGrid from "./k8s-hierarchy";
import Loading from "@/components/loading";

export default function Index() {
	// get the path parameter to parse the org id
	const { orgID } = useParams();

	const response = useQuery({
		queryKey: ["clusters", orgID],
		queryFn: () => getClusters(orgID as string),
	});

	if (response.isLoading || response.isFetching) {
		return <Loading />;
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

	return <K8sHierarchyGrid clusters={clusters} />;
}
