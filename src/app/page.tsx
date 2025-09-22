import { getOrganizations } from "@/actions/get_orgs";
import {
	dehydrate,
	HydrationBoundary,
	QueryClient,
} from "@tanstack/react-query";
import IndexClient from "./client";

export default async function Home() {
	const queryClient = new QueryClient();

	await queryClient.prefetchQuery({
		queryKey: ["organizations"],
		queryFn: getOrganizations,
	});

	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<IndexClient />
		</HydrationBoundary>
	);
}
