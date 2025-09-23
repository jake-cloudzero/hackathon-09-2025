"use client";

import { useMemo } from "react";
import K8sHierarchyGrid from "./k8s-hierarchy";
import { K8sCluster } from "@/app/types/k8s";
import { useQuery } from "@tanstack/react-query";
import { getClusters } from "@/actions/getClusters";

export default function Dev() {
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

	return <K8sHierarchyGrid clusters={clusters} />;
}
