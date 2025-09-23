"use client";

import { useState, useMemo, useCallback } from "react";
import { Grid, Hex, spiral } from "honeycomb-grid";
import { K8sCluster, K8sNode, K8sPod } from "@/app/types/k8s";
import {
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
} from "@/components/ui/hover-card";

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

// Generate a consistent color from a string (cloud account ID)
const generateColorFromId = (id: string): string => {
	// Simple hash function to convert string to number
	let hash = 0;
	for (let i = 0; i < id.length; i++) {
		const char = id.charCodeAt(i);
		hash = ((hash << 5) - hash) + char;
		hash = hash & hash; // Convert to 32-bit integer
	}

	// Convert hash to positive number
	const positiveHash = Math.abs(hash);

	// Generate HSL color with good saturation and lightness for visibility
	// Use golden angle approximation for better color distribution
	const hue = (positiveHash * 137.508) % 360; // Golden angle for better distribution
	const saturation = 65 + (positiveHash % 20); // 65-85% saturation
	const lightness = 45 + (positiveHash % 15); // 45-60% lightness

	// Convert HSL to hex
	const hslToHex = (h: number, s: number, l: number): string => {
		l /= 100;
		const a = s * Math.min(l, 1 - l) / 100;
		const f = (n: number) => {
			const k = (n + h / 30) % 12;
			const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
			return Math.round(255 * color).toString(16).padStart(2, '0');
		};
		return `#${f(0)}${f(8)}${f(4)}`;
	};

	return hslToHex(hue, saturation, lightness);
};

const getNodeColor = (node: K8sNode): string => {
	// Color based on resource availability
	const memoryGB = node.NODE_MEMORY / 1024;
	if (memoryGB >= 16) return "#10B981"; // Green for high memory
	if (memoryGB >= 8) return "#3B82F6"; // Blue for medium memory
	return "#F59E0B"; // Yellow for low memory
};

const getPodColor = (pod: K8sPod): string => {
	// Color based on workload type
	const workloadColors: Record<string, string> = {
		Deployment: "#10B981",
		StatefulSet: "#3B82F6",
		DaemonSet: "#8B5CF6",
		Job: "#F59E0B",
		CronJob: "#EC4899",
	};
	return workloadColors[pod.WORKLOAD_TYPE] || "#6B7280";
};

// Mock data generators for testing - these will be replaced by actual API calls
function generateMockNodes(cluster: K8sCluster): K8sNode[] {
	const instanceTypes = [
		"t3.medium",
		"t3.large",
		"t3.xlarge",
		"m5.large",
		"m5.xlarge",
	];
	return Array.from({ length: cluster.NODE_COUNT }, (_, i) => ({
		NODE_NAME: `${cluster.CLUSTER_NAME}-node-${i + 1}`,
		INSTANCE_TYPE:
			instanceTypes[Math.floor(Math.random() * instanceTypes.length)],
		CLOUD_LOCAL_ID: `i-${Math.random().toString(36).substring(2, 11)}`,
		NODE_CORES: [2, 4, 8, 16][Math.floor(Math.random() * 4)],
		NODE_MEMORY: [4096, 8192, 16384, 32768][Math.floor(Math.random() * 4)],
		POD_COUNT: Math.floor(Math.random() * 20) + 5,
	}));
}

function generateMockPods(node: K8sNode): K8sPod[] {
	const workloadTypes = [
		"Deployment",
		"StatefulSet",
		"DaemonSet",
		"Job",
		"CronJob",
	];
	const namespaces = [
		"default",
		"kube-system",
		"monitoring",
		"app",
		"database",
	];
	return Array.from({ length: node.POD_COUNT }, (_, i) => ({
		KUBERNETES_POD_ID: `${node.NODE_NAME}-pod-${i}`,
		KUBERNETES_POD_NAME: `pod-${Math.random()
			.toString(36)
			.substring(2, 11)}`,
		POD_NAME: `app-${Math.random().toString(36).substring(2, 7)}`,
		NAMESPACE: namespaces[Math.floor(Math.random() * namespaces.length)],
		WORKLOAD_TYPE:
			workloadTypes[Math.floor(Math.random() * workloadTypes.length)],
	}));
}

// External data fetching functions
// These should be replaced with actual API calls to fetch data
async function fetchNodes(cluster: K8sCluster): Promise<K8sNode[]> {
	// TODO: Replace with actual API call to fetch nodes for the given cluster
	// Example: const response = await fetch(`/api/clusters/${cluster.CLUSTER_NAME}/nodes`);
	// return response.json();

	// Mock implementation with delay
	await new Promise((resolve) => setTimeout(resolve, 1000));
	return generateMockNodes(cluster);
}

async function fetchPods(node: K8sNode): Promise<K8sPod[]> {
	// TODO: Replace with actual API call to fetch pods for the given node
	// Example: const response = await fetch(`/api/nodes/${node.NODE_NAME}/pods`);
	// return response.json();

	// Mock implementation with delay
	await new Promise((resolve) => setTimeout(resolve, 1000));
	return generateMockPods(node);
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
			{/* Show abbreviated content in cell if provided and not loading */}
			{!isLoading && renderContent && (
				<foreignObject
					x={-size * 0.5}
					y={-size * 0.2}
					width={size}
					height={size * 0.4}
					style={{ pointerEvents: "none" }}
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

	// If hover content is provided, wrap in HoverCard
	if (hoverContent && !isLoading) {
		return (
			<HoverCard openDelay={200} closeDelay={100}>
				<HoverCardTrigger asChild>{hexagonElement}</HoverCardTrigger>
				<HoverCardContent className="w-80" sideOffset={10}>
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
	const [loadingHexId, setLoadingHexId] = useState<string | null>(null);

	// Create dynamic color mapping for cloud accounts using seeded colors
	const accountColorMap = useMemo(() => {
		const uniqueAccounts = [...new Set(clusters.map(c => c.CLOUD_ACCOUNT_ID))];
		const colorMap: Record<string, string> = {};

		uniqueAccounts.forEach((accountId) => {
			colorMap[accountId] = generateColorFromId(accountId);
		});

		return colorMap;
	}, [clusters]);

	// Configuration constants
	const SPACING = 1.05;
	const GRID_WIDTH = 600;
	const GRID_HEIGHT = 600;
	const PARENT_ZOOM_SCALE = 6;
	const CHILD_ZOOM_SCALE = 0.5;
	const ANIMATION_DURATION = 500;
	const ANIMATION_COMPLETE_DELAY = 900;
	const ZOOM_ORIGIN_CLEAR_DELAY = 200;

	// Get current data based on navigation level
	const currentData = useMemo(() => {
		switch (navState.level) {
			case "clusters":
				return clusters;
			case "nodes":
				return navState.nodes || [];
			case "pods":
				return navState.pods || [];
			default:
				return [];
		}
	}, [navState.level, clusters, navState.nodes, navState.pods]);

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
					childData = await fetchNodes(item as K8sCluster);
				} else if (navState.level === "nodes") {
					// Fetch pods for the selected node
					childData = await fetchPods(item as K8sNode);
				}

				// After loading is complete, clear loading state and start the animation
				setLoadingHexId(null);
				setAnimationPhase("zooming-out");

				// Start zoom out animation
				setTimeout(() => {
					// Transition to zoom in phase
					setAnimationPhase("zooming-in");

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
					setAnimationPhase("idle");
				}, ANIMATION_COMPLETE_DELAY);
			} catch (error) {
				// Handle error - clear loading state and show error
				console.error("Failed to fetch data:", error);
				setLoadingHexId(null);
				// TODO: Add proper error handling/display
			}
		},
		[navState, SPACING]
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
			setAnimationPhase("reverse-zooming-out");

			setTimeout(() => {
				setAnimationPhase("reverse-zooming-in");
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
				setAnimationPhase("idle");
				// Delay clearing zoom origin to prevent snap
				setTimeout(() => {
					setZoomOrigin(null);
					setPersistentZoomOrigin(null);
				}, ZOOM_ORIGIN_CLEAR_DELAY);
			}, ANIMATION_COMPLETE_DELAY);
		}
	}, [navState, persistentZoomOrigin]);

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
			</div>
		) : null;

	const renderPodAbbrev = (_pod: K8sPod) => null; // No text for pods due to scale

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
						{(node.NODE_MEMORY / 1024).toFixed(1)} GB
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
				return accountColorMap[(item as K8sCluster).CLOUD_ACCOUNT_ID] || "#6B7280";
			case "nodes":
				return getNodeColor(item as K8sNode);
			case "pods":
				return getPodColor(item as K8sPod);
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
		<div className="min-h-screen bg-gray-900 flex items-center justify-center p-8">
			<div className="flex flex-col">
				<h1 className="text-3xl font-bold text-white mb-4">
					K8s Hierarchical Explorer
				</h1>

				{/* Breadcrumb navigation */}
				<div className="mb-6 flex items-center gap-2">
					<button
						onClick={navigateBack}
						disabled={navState.history.length <= 1}
						className="px-3 py-1 bg-gray-700 text-white rounded disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-600 transition-colors"
					>
						← Back
					</button>

					<div className="flex items-center gap-2 text-white">
						<span
							className={
								navState.level === "clusters"
									? "font-bold"
									: "opacity-70"
							}
						>
							Clusters
						</span>
						{navState.selectedCluster && (
							<>
								<span className="opacity-50">/</span>
								<span
									className={
										navState.level === "nodes"
											? "font-bold"
											: "opacity-70"
									}
								>
									{navState.selectedCluster.CLUSTER_NAME}
								</span>
							</>
						)}
						{navState.selectedNode && (
							<>
								<span className="opacity-50">/</span>
								<span
									className={
										navState.level === "pods"
											? "font-bold"
											: "opacity-70"
									}
								>
									{navState.selectedNode.NODE_NAME}
								</span>
							</>
						)}
					</div>
				</div>

				<div className="bg-gray-800 rounded-lg p-4 shadow-2xl">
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
											: persistentZoomOrigin // Keep using persistent zoom origin even in idle briefly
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
											isLoading={loadingHexId === hexId}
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
										hoverContent={getHoverFunction() as any}
										onClick={(item) =>
											handleCellClick(item, hex)
										}
										color={getColor(data)}
										spacing={SPACING}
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
										hoverContent={getHoverFunction() as any}
										onClick={(item) =>
											handleCellClick(item, hex)
										}
										color={getColor(data)}
										spacing={SPACING}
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
										hoverContent={getHoverFunction() as any}
										onClick={(item) =>
											handleCellClick(item, hex)
										}
										color={getColor(data)}
										spacing={SPACING}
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
							99% {
								transform: scale(1);
								opacity: 1;
							}
							100% {
								transform: scale(1);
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

				{/* Status legend */}
				<div className="mt-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 text-white text-sm max-w-[600px]">
					{navState.level === "clusters" && (
						<>
							{Object.entries(accountColorMap).map(([accountId, color]) => (
								<div key={accountId} className="flex items-center gap-2 min-w-0" title={accountId}>
									<div
										className="w-3 h-3 rounded flex-shrink-0"
										style={{ backgroundColor: color }}
									/>
									<span className="text-xs truncate">{accountId}</span>
								</div>
							))}
						</>
					)}
					{navState.level === "nodes" && (
						<>
							<div className="flex items-center gap-2">
								<div
									className="w-3 h-3 rounded flex-shrink-0"
									style={{ backgroundColor: "#10B981" }}
								/>
								<span className="text-xs">High Memory (16GB+)</span>
							</div>
							<div className="flex items-center gap-2">
								<div
									className="w-3 h-3 rounded flex-shrink-0"
									style={{ backgroundColor: "#3B82F6" }}
								/>
								<span className="text-xs">Medium Memory (8-15GB)</span>
							</div>
							<div className="flex items-center gap-2">
								<div
									className="w-3 h-3 rounded flex-shrink-0"
									style={{ backgroundColor: "#F59E0B" }}
								/>
								<span className="text-xs">Low Memory (&lt;8GB)</span>
							</div>
						</>
					)}
					{navState.level === "pods" && (
						<>
							<div className="flex items-center gap-2">
								<div
									className="w-3 h-3 rounded flex-shrink-0"
									style={{ backgroundColor: "#10B981" }}
								/>
								<span className="text-xs">Deployment</span>
							</div>
							<div className="flex items-center gap-2">
								<div
									className="w-3 h-3 rounded flex-shrink-0"
									style={{ backgroundColor: "#3B82F6" }}
								/>
								<span className="text-xs">StatefulSet</span>
							</div>
							<div className="flex items-center gap-2">
								<div
									className="w-3 h-3 rounded flex-shrink-0"
									style={{ backgroundColor: "#8B5CF6" }}
								/>
								<span className="text-xs">DaemonSet</span>
							</div>
							<div className="flex items-center gap-2">
								<div
									className="w-3 h-3 rounded flex-shrink-0"
									style={{ backgroundColor: "#F59E0B" }}
								/>
								<span className="text-xs">Job</span>
							</div>
						</>
					)}
				</div>
			</div>
		</div>
	);
}
