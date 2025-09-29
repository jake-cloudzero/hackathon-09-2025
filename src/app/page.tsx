"use client";

import { useQuery } from "@tanstack/react-query";
import { getOrganizations } from "@/actions/getOrgs";
import { Organization } from "@/types/organization";
import { JSX } from "react";

import {
	Table,
	TableBody,
	TableCaption,
	TableCell,
	TableFooter,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import Loading from "@/components/loading";

export default function Index() {
	const response = useQuery({
		queryKey: ["orgs", process.env.NEXT_PUBLIC_SNOWFLAKE_DATABASE!],
		queryFn: getOrganizations,
		staleTime: 60 * 60 * 1000, // 60 minutes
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

	const orgs: Organization[] = response.data;

	return (
		<div className="">
			<div className="max-w-[1200px] mx-auto p-8">
				<div className="bg-white border border-border">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead className="w-[100px]">
									NAME
								</TableHead>
								<TableHead>ORGANIZATION ID</TableHead>
								<TableHead>CLUSTER COUNT</TableHead>
								<TableHead className="text-right"></TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{orgs.map((item) => (
								<TableRow key={item.ORGANIZATION_ID}>
									<TableCell className="font-medium">
										{item.NAME}
									</TableCell>
									<TableCell>
										{item.ORGANIZATION_ID}
									</TableCell>
									<TableCell>{item.CLUSTER_COUNT}</TableCell>
									<TableCell className="text-right">
										<Button
											asChild
											className="rounded-[2px] bg-[#e42b01]"
										>
											<Link
												href={`/${item.ORGANIZATION_ID}`}
											>
												Explore
											</Link>
										</Button>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
			</div>
		</div>
	);
}
