"use client";

import { getOrganizations } from "@/actions/get_orgs";
import { useQuery } from "@tanstack/react-query";

export default function IndexClient() {
	const response = useQuery({
		queryKey: ["organizations"],
		queryFn: getOrganizations,
	});

	if (response.isLoading || response.isFetching) {
		return <div className="">LOADING</div>;
	}

	if (response.error) {
		return (
			<div className="">There was an issue: {response.error as any}</div>
		);
	}

	const orgs = response.data as any[];

	return (
		<div className="p-8">
			<ul>
				{orgs.map((item) => (
					<li className="p-4" key={item.ORGANIZATION_ID}>
						<p>ORG ID: {item.ORGANIZATION_ID}</p>
						<p>NAME: {item.NAME}</p>
					</li>
				))}
			</ul>
		</div>
	);
}
