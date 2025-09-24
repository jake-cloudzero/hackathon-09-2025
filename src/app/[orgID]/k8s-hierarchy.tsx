"use client";

import { useState, useMemo, useCallback } from "react";
import { Grid, Hex, spiral } from "honeycomb-grid";
import { K8sCluster, K8sNode, K8sPod } from "@/types/k8s";
import {
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
} from "@/components/ui/hover-card";
import { Input } from "@/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { getNodes } from "@/actions/getNodes";
import { getQueryClient } from "@/components/providers";
import { getPods } from "@/actions/getPods";
import { Button } from "@/components/ui/button";
import CloudZeroLogo from "@/components/cz";
import { useParams, useRouter } from "next/navigation";

type NavigationLevel = "clusters" | "nodes" | "pods";

type AnimationPhase =
	| "idle"
	| "loading"
	| "zooming-out"
	| "zooming-in"
	| "reverse-zooming-out"
	| "reverse-zooming-in";

interface NavigationState {
	level: NavigationLevel;
	selectedCluster?: K8sCluster;
	selectedNode?: K8sNode;
	nodes?: K8sNode[];
	pods?: K8sPod[];
	history: NavigationLevel[];
}

interface Point {
	x: number;
	y: number;
}

// Predefined color palette
const COLOR_PALETTE = [
	"#3795be",
	"#73d5aa",
	"#8069c7",
	"#f3b700",
	"#c2477b",
	"#ff8777",
	"#e42b01",
	"#6fcfdc",
	"#dd93ff",
	"#84db7a",
];

// Helper function to adjust color brightness
const adjustColorBrightness = (hexColor: string, factor: number): string => {
	// Convert hex to RGB
	const hex = hexColor.replace("#", "");
	const r = parseInt(hex.substring(0, 2), 16);
	const g = parseInt(hex.substring(2, 4), 16);
	const b = parseInt(hex.substring(4, 6), 16);

	// Adjust brightness
	const newR = Math.min(255, Math.max(0, Math.round(r + (255 - r) * factor)));
	const newG = Math.min(255, Math.max(0, Math.round(g + (255 - g) * factor)));
	const newB = Math.min(255, Math.max(0, Math.round(b + (255 - b) * factor)));

	// Convert back to hex
	const toHex = (n: number) => n.toString(16).padStart(2, "0");
	return `#${toHex(newR)}${toHex(newG)}${toHex(newB)}`;
};

// Create a color mapping function that uses colors sequentially
const createColorMapper = () => {
	const colorMapping = new Map<string, string>();
	let nextColorIndex = 0;
	let currentRound = 0; // Track which round of the palette we're on

	return (id: string | null | undefined): string => {
		// Handle null/undefined/empty string
		if (!id) {
			return "#6B7280"; // Default gray color for invalid inputs
		}

		// Check if we already have a color for this ID
		if (colorMapping.has(id)) {
			return colorMapping.get(id)!;
		}

		// Calculate which color and variation to use
		const baseColorIndex = nextColorIndex % COLOR_PALETTE.length;
		const baseColor = COLOR_PALETTE[baseColorIndex];

		// Apply variation based on which round we're on
		let finalColor = baseColor;
		if (currentRound > 0) {
			// Apply brightness variations for subsequent rounds
			const variationFactors = [0.2, -0.15, 0.35, -0.25, 0.45, -0.35];
			const factorIndex = (currentRound - 1) % variationFactors.length;
			const factor = variationFactors[factorIndex];
			finalColor = adjustColorBrightness(baseColor, factor);
		}

		// Store the mapping
		colorMapping.set(id, finalColor);

		// Move to the next color
		nextColorIndex++;

		// If we've used all colors in the palette, move to the next round
		if (nextColorIndex % COLOR_PALETTE.length === 0) {
			currentRound++;
		}

		return finalColor;
	};
};

// Generate a consistent color from a string using the predefined palette
const generateColorFromId = (id: string | null | undefined): string => {
	// For backwards compatibility, just use simple hash-based selection
	// The actual unique color assignment happens at the component level
	if (!id) {
		return "#6B7280";
	}

	let hash = 0;
	for (let i = 0; i < id.length; i++) {
		const char = id.charCodeAt(i);
		hash = (hash << 5) - hash + char;
		hash = hash & hash;
	}

	const positiveHash = Math.abs(hash);
	const colorIndex = positiveHash % COLOR_PALETTE.length;

	return COLOR_PALETTE[colorIndex];
};

async function fetchNodes(
	orgID: string,
	cluster: K8sCluster
): Promise<K8sNode[]> {
	// fetch with cache using react-query
	const client = getQueryClient();
	return await client.fetchQuery({
		queryKey: [
			"getNodes",
			orgID,
			cluster.CLOUD_ACCOUNT_ID,
			cluster.CLUSTER_NAME,
			cluster.REGION,
		],
		queryFn: () => getNodes(orgID, cluster),
	});
}

async function fetchPods(orgID: string, node: K8sNode): Promise<K8sPod[]> {
	// fetch with cache using react-query
	const client = getQueryClient();
	return await client.fetchQuery({
		queryKey: [
			"getPods",
			orgID,
			node.CLOUD_ACCOUNT_ID,
			node.CLUSTER_NAME,
			node.REGION,
			node.NODE_NAME,
		],
		queryFn: () => getPods(orgID, node),
	});
}

// Hexagon component with animation support
interface AnimatedHexagonProps<T> {
	hex: Hex;
	data: T;
	size: number;
	renderContent?: (data: T) => React.ReactNode;
	hoverContent?: (data: T) => React.ReactNode;
	onClick?: (data: T) => Promise<void> | void;
	color: string;
	spacing?: number;
	isLoading?: boolean;
	isAnimating?: boolean;
}

function AnimatedHexagon<T>({
	hex,
	data,
	size,
	renderContent,
	hoverContent,
	onClick,
	color,
	spacing = 1.05,
	isLoading = false,
	isAnimating = false,
}: AnimatedHexagonProps<T>) {
	const [isHovered, setIsHovered] = useState(false);

	const pathData = useMemo(() => {
		const angles = Array.from(
			{ length: 6 },
			(_, i) => (Math.PI / 3) * i - Math.PI / 6
		);

		const vertices = angles.map((angle) => ({
			x: size * Math.cos(angle),
			y: size * Math.sin(angle),
		}));

		// Radius for rounded corners - small value for subtle rounding
		const cornerRadius = size * 0.08; // 8% of size for corner radius

		// Create path with rounded corners
		let path = "";

		for (let i = 0; i < 6; i++) {
			const current = vertices[i];
			const prev = vertices[(i + 5) % 6];
			const next = vertices[(i + 1) % 6];

			// Calculate direction vectors
			const toPrev = { x: prev.x - current.x, y: prev.y - current.y };
			const toNext = { x: next.x - current.x, y: next.y - current.y };

			// Normalize
			const toPrevLength = Math.sqrt(
				toPrev.x * toPrev.x + toPrev.y * toPrev.y
			);
			const toNextLength = Math.sqrt(
				toNext.x * toNext.x + toNext.y * toNext.y
			);

			toPrev.x /= toPrevLength;
			toPrev.y /= toPrevLength;
			toNext.x /= toNextLength;
			toNext.y /= toNextLength;

			// Calculate control points for the curve
			const startPoint = {
				x: current.x + toPrev.x * cornerRadius,
				y: current.y + toPrev.y * cornerRadius,
			};

			const endPoint = {
				x: current.x + toNext.x * cornerRadius,
				y: current.y + toNext.y * cornerRadius,
			};

			if (i === 0) {
				// Move to the start point of the first edge
				path = `M ${startPoint.x} ${startPoint.y}`;
			} else {
				// Line to the start of this corner
				path += ` L ${startPoint.x} ${startPoint.y}`;
			}

			// Quadratic curve through the corner
			path += ` Q ${current.x} ${current.y} ${endPoint.x} ${endPoint.y}`;
		}

		path += " Z";
		return path;
	}, [size]);

	const x = hex.x * size * spacing;
	const y = hex.y * size * spacing;

	const handleClick = async () => {
		if (onClick) {
			await onClick(data);
		}
	};

	const hexagonElement = (
		<g transform={`translate(${x}, ${y})`}>
			<path
				d={pathData}
				fill={color}
				fillOpacity={isHovered ? 0.9 : 0.8}
				stroke="none"
				transform={isHovered ? "scale(1.05)" : "scale(1)"}
				onMouseEnter={() => setIsHovered(true)}
				onMouseLeave={() => setIsHovered(false)}
				onClick={handleClick}
				style={{
					cursor: "pointer",
					transformOrigin: "0 0",
					transition: "transform 0.2s ease, fill-opacity 0.2s ease",
					animation: isLoading
						? "fastPulse 0.5s ease-in-out infinite"
						: "none",
				}}
			/>
			{/* Show abbreviated content in cell if provided */}
			{renderContent && (
				<foreignObject
					x={-size * 0.8}
					y={-size * 0.3}
					width={size * 1.6}
					height={size * 0.6}
					style={{ pointerEvents: "none", overflow: "visible" }}
				>
					<div
						style={{
							width: "100%",
							height: "100%",
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
						}}
					>
						{renderContent(data)}
					</div>
				</foreignObject>
			)}
		</g>
	);

	// If hover content is provided and not animating, wrap in HoverCard
	if (hoverContent && !isLoading && !isAnimating) {
		return (
			<HoverCard openDelay={200} closeDelay={100}>
				<HoverCardTrigger asChild>{hexagonElement}</HoverCardTrigger>
				<HoverCardContent
					className="w-80 rounded-[0px]"
					sideOffset={10}
				>
					{hoverContent(data)}
				</HoverCardContent>
			</HoverCard>
		);
	}

	return hexagonElement;
}

// Component props
interface K8sHierarchyGridProps {
	clusters: K8sCluster[];
}

// Main hierarchical grid component
export default function K8sHierarchyGrid({ clusters }: K8sHierarchyGridProps) {
	const [navState, setNavState] = useState<NavigationState>({
		level: "clusters",
		history: ["clusters"],
	});
	const [zoomOrigin, setZoomOrigin] = useState<Point | null>(null);
	const [persistentZoomOrigin, setPersistentZoomOrigin] =
		useState<Point | null>(null);
	const [animationPhase, setAnimationPhase] =
		useState<AnimationPhase>("idle");
	const [previousAnimationPhase, setPreviousAnimationPhase] =
		useState<AnimationPhase>("idle");
	const [loadingHexId, setLoadingHexId] = useState<string | null>(null);
	const [searchQuery, setSearchQuery] = useState<string>("");
	const [searchHistory, setSearchHistory] = useState<
		Record<NavigationLevel, string>
	>({
		clusters: "",
		nodes: "",
		pods: "",
	});
	const [colorGrouping, setColorGrouping] = useState<{
		clusters: keyof K8sCluster;
		nodes: keyof K8sNode;
		pods: keyof K8sPod;
	}>({
		clusters: "CLOUD_ACCOUNT_ID",
		nodes: "INSTANCE_TYPE",
		pods: "NAMESPACE",
	});

	// Configuration constants
	const SPACING = 1.05;
	const GRID_WIDTH = 600;
	const GRID_HEIGHT = 600;
	const PARENT_ZOOM_SCALE = 6;
	const CHILD_ZOOM_SCALE = 0.5;
	const ANIMATION_DURATION = 500;
	const ANIMATION_COMPLETE_DELAY = 900;
	const ZOOM_ORIGIN_CLEAR_DELAY = 200;

	// get the path parameter to parse the org id
	const { orgID } = useParams();

	// get the router for navigations
	const router = useRouter();

	// Get current data based on navigation level and apply search filter
	const currentData = useMemo(() => {
		let data: (K8sCluster | K8sNode | K8sPod)[] = [];

		switch (navState.level) {
			case "clusters":
				data = clusters;
				break;
			case "nodes":
				data = navState.nodes || [];
				break;
			case "pods":
				data = navState.pods || [];
				break;
		}

		// Apply search filter if query is present
		if (searchQuery.trim()) {
			const query = searchQuery.toLowerCase().trim();
			data = data.filter((item) => {
				if (navState.level === "clusters") {
					return (
						item as K8sCluster
					).CLUSTER_NAME.toLowerCase().includes(query);
				} else if (navState.level === "nodes") {
					return (item as K8sNode).NODE_NAME.toLowerCase().includes(
						query
					);
				} else if (navState.level === "pods") {
					return (item as K8sPod).POD_NAME.toLowerCase().includes(
						query
					);
				}
				return false;
			});
		}

		return data;
	}, [navState.level, clusters, navState.nodes, navState.pods, searchQuery]);

	// Create color mapper for the current view to ensure unique colors
	const colorMapper = useMemo(() => {
		// First, count occurrences of each unique value
		const valueCounts = new Map<string, number>();

		currentData.forEach((item) => {
			let value: string;
			switch (navState.level) {
				case "clusters":
					value = String(
						(item as K8sCluster)[colorGrouping.clusters]
					);
					break;
				case "nodes":
					value = String((item as K8sNode)[colorGrouping.nodes]);
					break;
				case "pods":
					value = String((item as K8sPod)[colorGrouping.pods]);
					break;
				default:
					return;
			}
			valueCounts.set(value, (valueCounts.get(value) || 0) + 1);
		});

		// Sort by count (descending) to determine color assignment order
		const sortedValues = Array.from(valueCounts.entries())
			.sort(([, a], [, b]) => b - a)
			.map(([value]) => value);

		// Create a mapper that pre-assigns colors based on frequency
		const mapper = createColorMapper();
		const preAssignedColors = new Map<string, string>();

		// Pre-assign colors in order of frequency
		sortedValues.forEach((value) => {
			preAssignedColors.set(value, mapper(value));
		});

		// Return a function that uses the pre-assigned colors
		return (id: string | null | undefined): string => {
			if (!id) return "#6B7280";
			return preAssignedColors.get(id) || mapper(id);
		};
	}, [navState.level, colorGrouping, searchQuery, currentData]); // Reset mapper when view or data changes

	// Navigate to deeper level
	const navigateForward = useCallback(
		async (item: any, hex: Hex, hexSize: number) => {
			// Set loading state for specific hexagon
			const hexId = `${hex.q},${hex.r},${hex.s}`;
			setLoadingHexId(hexId);

			const x = hex.x * hexSize * SPACING;
			const y = hex.y * hexSize * SPACING;
			setZoomOrigin({ x, y });
			setPersistentZoomOrigin({ x, y }); // Store for reverse animation

			try {
				// Fetch child data based on current level
				let childData: K8sNode[] | K8sPod[] = [];

				if (navState.level === "clusters") {
					// Fetch nodes for the selected cluster
					childData = await fetchNodes(
						orgID as string,
						item as K8sCluster
					);
				} else if (navState.level === "nodes") {
					// Fetch pods for the selected node
					childData = await fetchPods(
						orgID as string,
						item as K8sNode
					);
				}

				// After loading is complete, clear loading state and start the animation
				setLoadingHexId(null);
				setPreviousAnimationPhase(animationPhase);
				setAnimationPhase("zooming-out");

				// Start zoom out animation
				setTimeout(() => {
					// Transition to zoom in phase
					setPreviousAnimationPhase("zooming-out");
					setAnimationPhase("zooming-in");

					// Save current search to history before clearing
					setSearchHistory((prev) => ({
						...prev,
						[navState.level]: searchQuery,
					}));
					setSearchQuery(""); // Clear search for new level

					if (navState.level === "clusters") {
						setNavState({
							level: "nodes",
							selectedCluster: item as K8sCluster,
							nodes: childData as K8sNode[],
							pods: undefined,
							history: [...navState.history, "nodes"],
						});
					} else if (navState.level === "nodes") {
						setNavState({
							level: "pods",
							selectedCluster: navState.selectedCluster,
							selectedNode: item as K8sNode,
							nodes: navState.nodes,
							pods: childData as K8sPod[],
							history: [...navState.history, "pods"],
						});
					}
				}, ANIMATION_DURATION);

				// Complete animation
				setTimeout(() => {
					setZoomOrigin(null);
					setPreviousAnimationPhase("zooming-in");
					setAnimationPhase("idle");
				}, ANIMATION_COMPLETE_DELAY);
			} catch (error) {
				// Handle error - clear loading state and show error
				console.error("Failed to fetch data:", error);
				setLoadingHexId(null);
				// TODO: Add proper error handling/display
			}
		},
		[navState, SPACING, searchQuery]
	);

	// Navigate back
	const navigateBack = useCallback(() => {
		if (navState.history.length > 1) {
			const newHistory = navState.history.slice(0, -1);
			const previousLevel = newHistory[newHistory.length - 1];

			// Use the stored zoom origin for reverse animation
			if (persistentZoomOrigin) {
				setZoomOrigin(persistentZoomOrigin);
			}
			setPreviousAnimationPhase(animationPhase);
			setAnimationPhase("reverse-zooming-out");

			setTimeout(() => {
				setPreviousAnimationPhase("reverse-zooming-out");
				setAnimationPhase("reverse-zooming-in");

				// Restore the search from history for the previous level
				setSearchQuery(searchHistory[previousLevel] || "");

				setNavState({
					level: previousLevel,
					selectedCluster:
						previousLevel === "clusters"
							? undefined
							: navState.selectedCluster,
					selectedNode:
						previousLevel === "pods"
							? navState.selectedNode
							: undefined,
					nodes:
						previousLevel === "nodes" ? navState.nodes : undefined,
					pods: previousLevel === "pods" ? navState.pods : undefined,
					history: newHistory,
				});
			}, ANIMATION_DURATION);

			setTimeout(() => {
				setPreviousAnimationPhase("reverse-zooming-in");
				setAnimationPhase("idle");
				// Clear zoom origin immediately when coming from reverse animation
				setZoomOrigin(null);
				// Don't clear persistent zoom origin - keep it for potential forward animations
			}, ANIMATION_COMPLETE_DELAY);
		} else {
			// navigate backwards
			router.back();
		}
	}, [navState, persistentZoomOrigin, searchHistory]);

	// Grid calculation
	const { hexagons, hexSize } = useMemo(() => {
		// Ensure minimum radius for small counts
		const minRadius =
			currentData.length <= 3
				? 1
				: Math.ceil(Math.sqrt(currentData.length / 3)) + 1;
		const maxRadius = Math.max(
			minRadius,
			Math.ceil(Math.sqrt(currentData.length / 3)) + 1
		);
		const grid = new Grid(Hex, spiral({ radius: maxRadius }));
		const allHexes = Array.from(grid).slice(0, currentData.length);

		// Calculate the actual bounds with spacing
		let minX = Infinity,
			maxX = -Infinity;
		let minY = Infinity,
			maxY = -Infinity;

		allHexes.forEach((hex) => {
			// Account for spacing in the bounds calculation
			const x = hex.x * SPACING;
			const y = hex.y * SPACING;
			minX = Math.min(minX, x);
			maxX = Math.max(maxX, x);
			minY = Math.min(minY, y);
			maxY = Math.max(maxY, y);
		});

		// Handle edge case for very small grids
		if (currentData.length === 0) {
			return { hexagons: [], hexSize: 50 };
		}

		// For single items or when bounds are zero, set reasonable defaults
		if (minX === maxX) {
			minX = -1;
			maxX = 1;
		}
		if (minY === maxY) {
			minY = -1;
			maxY = 1;
		}

		// Add extra margin for the hexagon size itself (hexagons extend beyond their center point)
		const hexMargin = 1.2;
		const width = maxX - minX + hexMargin * 2;
		const height = maxY - minY + hexMargin * 2;

		// Calculate the maximum dimension considering the actual hexagon shape
		// Hexagons are wider than they are tall
		const hexWidthFactor = 1.0; // Simplified for better centering
		const effectiveWidth = width * hexWidthFactor;
		const maxDimension = Math.max(effectiveWidth, height);

		// Adjust padding based on count for better fit
		const paddingFactor = currentData.length <= 3 ? 0.6 : 0.75;
		// Use the smaller dimension to ensure it fits in non-square grids
		const containerMin = Math.min(GRID_WIDTH, GRID_HEIGHT);
		const calculatedHexSize = (containerMin * paddingFactor) / maxDimension;

		return {
			hexagons: allHexes.map((hex, index) => ({
				hex,
				data: currentData[index],
			})),
			hexSize: calculatedHexSize,
		};
	}, [currentData, GRID_WIDTH, GRID_HEIGHT, SPACING]);

	const viewBox = `-${GRID_WIDTH / 2} -${
		GRID_HEIGHT / 2
	} ${GRID_WIDTH} ${GRID_HEIGHT}`;

	// Abbreviated render functions for in-cell display (minimal info)
	// Only show text if there are 20 or fewer items
	const showText = currentData.length <= 20;
	const showSmall = currentData.length <= 200;

	const renderClusterAbbrev = (cluster: K8sCluster) =>
		showText ? (
			<div
				style={{
					color: "white",
					fontSize: "10px",
					textAlign: "center",
					fontWeight: "bold",
				}}
			>
				{cluster.CLUSTER_NAME}
				<br />
				Nodes: {cluster.NODE_COUNT}
			</div>
		) : showSmall ? (
			<div className="text-white text-[10px] text-center font-bold">
				{cluster.NODE_COUNT}
			</div>
		) : null;

	const renderNodeAbbrev = (node: K8sNode) =>
		showText ? (
			<div
				style={{
					color: "white",
					fontSize: "9px",
					textAlign: "center",
					fontWeight: "bold",
				}}
			>
				{node.NODE_NAME.split("-").slice(-2).join("-")}
				<br />
				Pods: {node.POD_COUNT}
			</div>
		) : showSmall ? (
			<div className="text-white text-[10px] text-center font-bold">
				{node.POD_COUNT}
			</div>
		) : null;

	const renderPodAbbrev = (pod: K8sPod) =>
		showText ? (
			<div
				style={{
					color: "white",
					fontSize: "9px",
					textAlign: "center",
					fontWeight: "bold",
				}}
			>
				{pod.POD_NAME.split("-").slice(-2).join("-")}
				<br />
			</div>
		) : null;

	// Detailed hover card content
	const renderClusterHover = (cluster: K8sCluster) => (
		<div className="space-y-2">
			<div>
				<div
					className="text-sm font-semibold truncate"
					title={cluster.CLUSTER_NAME}
				>
					{cluster.CLUSTER_NAME}
				</div>
				<div className="text-xs text-muted-foreground">
					Kubernetes Cluster
				</div>
			</div>
			<hr />
			<div className="space-y-1 text-xs">
				<div className="flex justify-between">
					<span className="text-muted-foreground">Region:</span>
					<span className="font-medium">{cluster.REGION}</span>
				</div>
				<div className="flex justify-between">
					<span className="text-muted-foreground">Node Count:</span>
					<span className="font-medium">{cluster.NODE_COUNT}</span>
				</div>
				<div className="flex justify-between">
					<span className="text-muted-foreground">Account ID:</span>
					<span className="font-medium text-[10px]">
						{cluster.CLOUD_ACCOUNT_ID}
					</span>
				</div>
			</div>
		</div>
	);

	const renderNodeHover = (node: K8sNode) => (
		<div className="space-y-2">
			<div>
				<div
					className="text-sm font-semibold truncate"
					title={node.NODE_NAME}
				>
					{node.NODE_NAME}
				</div>
				<div className="text-xs text-muted-foreground">
					Kubernetes Node
				</div>
			</div>
			<hr />
			<div className="space-y-1 text-xs">
				<div className="flex justify-between">
					<span className="text-muted-foreground">
						Instance Type:
					</span>
					<span className="font-medium">{node.INSTANCE_TYPE}</span>
				</div>
				<div className="flex justify-between">
					<span className="text-muted-foreground">Cores:</span>
					<span className="font-medium">{node.NODE_CORES}</span>
				</div>
				<div className="flex justify-between">
					<span className="text-muted-foreground">Memory:</span>
					<span className="font-medium">
						{(node.NODE_MEMORY / 1000 ** 3).toFixed(1)} GB
					</span>
				</div>
				<div className="flex justify-between">
					<span className="text-muted-foreground">Pod Count:</span>
					<span className="font-medium">{node.POD_COUNT}</span>
				</div>
				<div className="flex justify-between">
					<span className="text-muted-foreground">Instance ID:</span>
					<span className="font-medium text-[10px]">
						{node.CLOUD_LOCAL_ID}
					</span>
				</div>
			</div>
		</div>
	);

	const renderPodHover = (pod: K8sPod) => (
		<div className="space-y-2">
			<div>
				<div
					className="text-sm font-semibold truncate"
					title={pod.POD_NAME}
				>
					{pod.POD_NAME}
				</div>
				<div className="text-xs text-muted-foreground">
					Kubernetes Pod
				</div>
			</div>
			<hr />
			<div className="space-y-1 text-xs">
				<div className="flex justify-between">
					<span className="text-muted-foreground">Namespace:</span>
					<span className="font-medium">{pod.NAMESPACE}</span>
				</div>
				<div className="flex justify-between">
					<span className="text-muted-foreground">
						Workload Type:
					</span>
					<span className="font-medium">{pod.WORKLOAD_TYPE}</span>
				</div>
				<div className="flex justify-between">
					<span className="text-muted-foreground">Full Name:</span>
					<span className="font-medium text-[10px] break-all">
						{pod.KUBERNETES_POD_NAME}
					</span>
				</div>
				<div className="flex justify-between">
					<span className="text-muted-foreground">Pod ID:</span>
					<span className="font-medium text-[10px] break-all">
						{pod.KUBERNETES_POD_ID}
					</span>
				</div>
			</div>
		</div>
	);

	const getRenderFunction = () => {
		switch (navState.level) {
			case "clusters":
				return renderClusterAbbrev;
			case "nodes":
				return renderNodeAbbrev;
			case "pods":
				return renderPodAbbrev;
			default:
				return () => null;
		}
	};

	const getHoverFunction = () => {
		switch (navState.level) {
			case "clusters":
				return renderClusterHover;
			case "nodes":
				return renderNodeHover;
			case "pods":
				return renderPodHover;
			default:
				return () => null;
		}
	};

	const getColor = (item: any) => {
		switch (navState.level) {
			case "clusters":
				const clusterField = String(
					(item as K8sCluster)[colorGrouping.clusters]
				);
				return colorMapper(clusterField);
			case "nodes":
				const nodeField = String(
					(item as K8sNode)[colorGrouping.nodes]
				);
				return colorMapper(nodeField);
			case "pods":
				const podField = String((item as K8sPod)[colorGrouping.pods]);
				return colorMapper(podField);
			default:
				return "#6B7280";
		}
	};

	const handleCellClick = (item: any, hex: Hex) => {
		if (navState.level !== "pods") {
			navigateForward(item, hex, hexSize);
		} else {
			console.log("Pod clicked:", item);
		}
	};

	return (
		<div className="flex items-center justify-center p-8">
			<div className="flex flex-col">
				{/* Breadcrumb navigation */}
				<div className="mb-6 flex items-center gap-2 max-w-[600px]">
					<Button
						variant="default"
						onClick={navigateBack}
						className="px-3 py-1 rounded disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex-shrink-0 rounded-md bg-[#e42b01] rounded-[2px]"
					>
						← Back
					</Button>

					<div className="flex items-center gap-2 min-w-0 overflow-hidden">
						<span
							className={
								navState.level === "clusters"
									? "font-bold flex-shrink-0"
									: "opacity-70 flex-shrink-0"
							}
						>
							Clusters
						</span>
						{navState.selectedCluster && (
							<>
								<span className="opacity-50 flex-shrink-0">
									/
								</span>
								<span
									className={
										navState.level === "nodes"
											? "font-bold truncate"
											: "opacity-70 truncate"
									}
									title={
										navState.selectedCluster.CLUSTER_NAME
									}
								>
									{navState.selectedCluster.CLUSTER_NAME}
								</span>
							</>
						)}
						{navState.selectedNode && (
							<>
								<span className="opacity-50 flex-shrink-0">
									/
								</span>
								<span
									className={
										navState.level === "pods"
											? "font-bold truncate"
											: "opacity-70 truncate"
									}
									title={navState.selectedNode.NODE_NAME}
								>
									{navState.selectedNode.NODE_NAME}
								</span>
							</>
						)}
					</div>
				</div>

				{/* Search bar and color grouping selector */}
				<div className="mb-4 w-full flex gap-3">
					<Input
						type="text"
						placeholder={`Search ${navState.level}...`}
						value={searchQuery}
						onChange={(e) => setSearchQuery(e.target.value)}
						className="flex-1 bg-white border border-border rounded-[0px]"
					/>
					<Select
						value={colorGrouping[navState.level]}
						onValueChange={(value) => {
							setColorGrouping((prev) => ({
								...prev,
								[navState.level]: value,
							}));
						}}
					>
						<SelectTrigger className="w-[200px] bg-white border border-border rounded-[0px]">
							<SelectValue placeholder="Group colors by..." />
						</SelectTrigger>
						<SelectContent className="rounded-[0px]">
							{navState.level === "clusters" && (
								<>
									<SelectItem value="CLOUD_ACCOUNT_ID">
										Cloud Account ID
									</SelectItem>
									<SelectItem value="CLUSTER_NAME">
										Cluster Name
									</SelectItem>
									<SelectItem value="REGION">
										Region
									</SelectItem>
									<SelectItem value="CLOUD_PROVIDER">
										Cloud Provider
									</SelectItem>
									<SelectItem value="NODE_COUNT">
										Node Count
									</SelectItem>
								</>
							)}
							{navState.level === "nodes" && (
								<>
									<SelectItem value="INSTANCE_TYPE">
										Instance Type
									</SelectItem>
									<SelectItem value="NODE_NAME">
										Node Name
									</SelectItem>
									<SelectItem value="CLOUD_LOCAL_ID">
										Cloud Instance ID
									</SelectItem>
									<SelectItem value="REGION">
										Region
									</SelectItem>
									<SelectItem value="CLOUD_PROVIDER">
										Cloud Provider
									</SelectItem>
									<SelectItem value="NODE_CORES">
										CPU Cores
									</SelectItem>
									<SelectItem value="NODE_MEMORY">
										Memory
									</SelectItem>
									<SelectItem value="POD_COUNT">
										Pod Count
									</SelectItem>
									<SelectItem value="CLOUD_ACCOUNT_ID">
										Cloud Account ID
									</SelectItem>
									<SelectItem value="CLUSTER_NAME">
										Cluster Name
									</SelectItem>
								</>
							)}
							{navState.level === "pods" && (
								<>
									<SelectItem value="NAMESPACE">
										Namespace
									</SelectItem>
									<SelectItem value="WORKLOAD_TYPE">
										Workload Type
									</SelectItem>
									<SelectItem value="POD_NAME">
										Pod Name
									</SelectItem>
									<SelectItem value="KUBERNETES_POD_NAME">
										K8s Pod Name
									</SelectItem>
									<SelectItem value="KUBERNETES_POD_ID">
										K8s Pod ID
									</SelectItem>
									<SelectItem value="NODE_NAME">
										Node Name
									</SelectItem>
									<SelectItem value="CLOUD_ACCOUNT_ID">
										Cloud Account ID
									</SelectItem>
									<SelectItem value="CLUSTER_NAME">
										Cluster Name
									</SelectItem>
								</>
							)}
						</SelectContent>
					</Select>
				</div>

				<div className="relative">
					<div className="p-4 inline-block bg-white border rounded-[0px]">
						<svg
							viewBox={viewBox}
							className="block"
							style={{
								width: `${GRID_WIDTH}px`,
								height: `${GRID_HEIGHT}px`,
							}}
						>
							{/* Main grid - only show during idle or forward zoom-out */}
							{(animationPhase === "idle" ||
								animationPhase === "zooming-out") && (
								<g
									style={{
										transform:
											animationPhase === "zooming-out"
												? `scale(${PARENT_ZOOM_SCALE})`
												: "scale(1)",
										opacity:
											animationPhase === "zooming-out"
												? 0
												: 1,
										transformOrigin:
											animationPhase === "zooming-out" &&
											zoomOrigin
												? `${zoomOrigin.x}px ${zoomOrigin.y}px`
												: // Only use persistent zoom origin in idle if we came from forward animation
												persistentZoomOrigin &&
												  previousAnimationPhase ===
														"zooming-in"
												? `${persistentZoomOrigin.x}px ${persistentZoomOrigin.y}px`
												: "0px 0px",
										transition:
											animationPhase === "zooming-out"
												? "transform 0.5s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.5s ease-out"
												: "none",
									}}
								>
									{hexagons.map(({ hex, data }, index) => {
										const hexId = `${hex.q},${hex.r},${hex.s}`;
										return (
											<AnimatedHexagon
												key={`${navState.level}-${index}`}
												hex={hex}
												data={data as any}
												size={hexSize}
												renderContent={
													getRenderFunction() as any
												}
												hoverContent={
													getHoverFunction() as any
												}
												onClick={(item) =>
													handleCellClick(item, hex)
												}
												color={getColor(data)}
												spacing={SPACING}
												isLoading={
													loadingHexId === hexId
												}
												isAnimating={
													animationPhase !== "idle"
												}
											/>
										);
									})}
								</g>
							)}

							{/* Next grid (child) - forward animation */}
							{animationPhase === "zooming-in" && (
								<g
									style={{
										transform: `scale(${CHILD_ZOOM_SCALE})`,
										opacity: 0,
										transformOrigin: "0px 0px",
										animation:
											"childZoomIn 0.5s cubic-bezier(0.4, 0, 0.2, 1) forwards",
									}}
								>
									{hexagons.map(({ hex, data }, index) => (
										<AnimatedHexagon
											key={`${navState.level}-new-${index}`}
											hex={hex}
											data={data as any}
											size={hexSize}
											renderContent={
												getRenderFunction() as any
											}
											hoverContent={
												getHoverFunction() as any
											}
											onClick={(item) =>
												handleCellClick(item, hex)
											}
											color={getColor(data)}
											spacing={SPACING}
											isAnimating={true}
										/>
									))}
								</g>
							)}

							{/* Current grid - reverse animation (child fading out) */}
							{animationPhase === "reverse-zooming-out" && (
								<g
									style={{
										transform: "scale(1)",
										opacity: 1,
										transformOrigin: "0px 0px",
										animation:
											"childZoomOutSimple 0.5s cubic-bezier(0.4, 0, 0.2, 1) forwards",
									}}
								>
									{hexagons.map(({ hex, data }, index) => (
										<AnimatedHexagon
											key={`${navState.level}-reverse-${index}`}
											hex={hex}
											data={data as any}
											size={hexSize}
											renderContent={
												getRenderFunction() as any
											}
											hoverContent={
												getHoverFunction() as any
											}
											onClick={(item) =>
												handleCellClick(item, hex)
											}
											color={getColor(data)}
											spacing={SPACING}
											isAnimating={true}
										/>
									))}
								</g>
							)}

							{/* Parent grid - reverse animation (zooming back in) */}
							{animationPhase === "reverse-zooming-in" && (
								<g
									style={{
										transformOrigin: zoomOrigin
											? `${zoomOrigin.x}px ${zoomOrigin.y}px`
											: "0px 0px",
										animation:
											"parentZoomIn 0.5s cubic-bezier(0.4, 0, 0.2, 1) both",
									}}
								>
									{hexagons.map(({ hex, data }, index) => (
										<AnimatedHexagon
											key={`${navState.level}-parent-${index}`}
											hex={hex}
											data={data as any}
											size={hexSize}
											renderContent={
												getRenderFunction() as any
											}
											hoverContent={
												getHoverFunction() as any
											}
											onClick={(item) =>
												handleCellClick(item, hex)
											}
											color={getColor(data)}
											spacing={SPACING}
											isAnimating={true}
										/>
									))}
								</g>
							)}
						</svg>

						<style jsx>{`
							@keyframes childZoomIn {
								from {
									transform: scale(0.5);
									opacity: 0;
								}
								to {
									transform: scale(1);
									opacity: 1;
								}
							}

							@keyframes childZoomOutSimple {
								from {
									transform: scale(1);
									opacity: 1;
								}
								to {
									transform: scale(0.5);
									opacity: 0;
								}
							}

							@keyframes parentZoomIn {
								0% {
									transform: scale(6);
									opacity: 0;
								}
								100% {
									transform: scale(0.755);
									opacity: 1;
								}
							}

							@keyframes fastPulse {
								0%,
								100% {
									opacity: 0.8;
								}
								50% {
									opacity: 0.5;
								}
							}
						`}</style>
					</div>

					{/* Dynamic legend based on actual data */}
					<div className="mt-4 flex flex-wrap gap-3 text-sm max-w-[600px]">
						{navState.level === "clusters" &&
							(() => {
								// Group clusters by selected field and count
								const groupField = colorGrouping.clusters;
								const groups = new Map<string, number>();

								// Count occurrences
								currentData.forEach((item) => {
									const value = String(
										(item as K8sCluster)[groupField]
									);
									groups.set(
										value,
										(groups.get(value) || 0) + 1
									);
								});

								// Sort by count (descending) to match color assignment
								const sortedGroups = Array.from(
									groups.entries()
								).sort(([, a], [, b]) => b - a);

								return sortedGroups.map(([value, count]) => (
									<div
										key={value}
										className="flex items-center gap-2"
										title={value}
									>
										<div
											className="w-3 h-3 rounded"
											style={{
												backgroundColor:
													colorMapper(value),
											}}
										/>
										<span className="text-xs">
											{value.length > 20
												? value.substring(0, 17) + "..."
												: value}{" "}
											({count})
										</span>
									</div>
								));
							})()}

						{navState.level === "nodes" &&
							navState.nodes &&
							(() => {
								// Group nodes by selected field and count
								const groupField = colorGrouping.nodes;
								const groups = new Map<string, number>();

								// Count occurrences
								currentData.forEach((item) => {
									const value = String(
										(item as K8sNode)[groupField]
									);
									groups.set(
										value,
										(groups.get(value) || 0) + 1
									);
								});

								// Sort by count (descending) to match color assignment
								const sortedGroups = Array.from(
									groups.entries()
								).sort(([, a], [, b]) => b - a);

								// Take top 6 groups if there are many
								const displayEntries =
									sortedGroups.length > 6
										? sortedGroups.slice(0, 6)
										: sortedGroups;

								return displayEntries.map(([value, count]) => (
									<div
										key={value}
										className="flex items-center gap-2"
									>
										<div
											className="w-3 h-3 rounded"
											style={{
												backgroundColor:
													colorMapper(value),
											}}
										/>
										<span className="text-xs">
											{value} ({count})
										</span>
									</div>
								));
							})()}

						{navState.level === "pods" &&
							navState.pods &&
							(() => {
								// Group pods by selected field and count
								const groupField = colorGrouping.pods;
								const groups = new Map<string, number>();

								// Count occurrences
								currentData.forEach((item) => {
									const value = String(
										(item as K8sPod)[groupField]
									);
									groups.set(
										value,
										(groups.get(value) || 0) + 1
									);
								});

								// Sort by count (descending) to match color assignment
								const sortedGroups = Array.from(
									groups.entries()
								).sort(([, a], [, b]) => b - a);

								return sortedGroups.map(([value, count]) => (
									<div
										key={value}
										className="flex items-center gap-2"
									>
										<div
											className="w-3 h-3 rounded"
											style={{
												backgroundColor:
													colorMapper(value),
											}}
										/>
										<span className="text-xs">
											{value} ({count})
										</span>
									</div>
								));
							})()}
					</div>
				</div>
			</div>
		</div>
	);
}
