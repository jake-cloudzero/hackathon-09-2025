import { Loader2Icon } from "lucide-react";

export default function Loading() {
	return (
		<div className="grid place-items-center pt-20">
			<Loader2Icon className="animate-spin text-primary h-[50px] w-[50]" />
		</div>
	);
}
