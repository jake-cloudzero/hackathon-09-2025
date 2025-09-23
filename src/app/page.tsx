import {
	dehydrate,
	HydrationBoundary,
	QueryClient,
} from "@tanstack/react-query";
import IndexClient from "./client";
import { getClusters } from "@/actions/getClusters";

export default async function Index() {
	// const queryClient = new QueryClient();

	// await queryClient.prefetchQuery({
	// 	queryKey: ["clusters"],
	// 	queryFn: getClusters,
	// });

	return (
		// <HydrationBoundary state={dehydrate(queryClient)}>
		<IndexClient />
		// </HydrationBoundary>
	);
}
