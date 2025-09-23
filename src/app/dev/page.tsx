"use client";

import { useState, useMemo } from "react";
import { Grid, Hex, spiral } from "honeycomb-grid";

// Mock data generator
const generateMockData = (index: number) => {
  const types = ["primary", "secondary", "tertiary", "neutral", "highlight"];
  const labels = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta"];

  return {
    id: `hex-${index}`,
    value: Math.floor(Math.random() * 100),
    type: types[index % types.length],
    label: labels[index % labels.length],
    depth: Math.floor(index / 6), // Ring depth in spiral
  };
};

// Color mapping for different types
const typeColors: Record<string, string> = {
  primary: "#3B82F6",
  secondary: "#10B981",
  tertiary: "#F59E0B",
  neutral: "#6B7280",
  highlight: "#EF4444",
};

interface HexagonProps<T> {
  hex: Hex;
  data: T;
  size: number;
  renderContent?: (data: T) => React.ReactNode;
  onClick?: (data: T) => void | Promise<void>;
}

function Hexagon<T>({ hex, data, size, renderContent, onClick }: HexagonProps<T>) {
  const [isHovered, setIsHovered] = useState(false);

  // Calculate hexagon points for SVG
  const points = useMemo(() => {
    const angles = Array.from({ length: 6 }, (_, i) => (Math.PI / 3) * i - Math.PI / 6);
    return angles
      .map(angle => {
        const x = size * Math.cos(angle);
        const y = size * Math.sin(angle);
        return `${x},${y}`;
      })
      .join(" ");
  }, [size]);

  // Add small gap between hexagons (3% spacing)
  const spacing = 1.03;
  const x = hex.x * size * spacing;
  const y = hex.y * size * spacing;

  const handleClick = async () => {
    if (onClick) {
      await onClick(data);
    }
  };

  return (
    <g transform={`translate(${x}, ${y})`}>
      <polygon
        points={points}
        fill={(data as any).type ? typeColors[(data as any).type] : "#6B7280"}
        stroke="none"
        transform={isHovered ? "scale(1.05)" : "scale(1)"}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onClick={handleClick}
        style={{
          cursor: "pointer",
          transformOrigin: "0 0",
          transition: "transform 0.2s ease"
        }}
      />
      {renderContent && (
        <foreignObject
          x={-size * 0.8}
          y={-size * 0.8}
          width={size * 1.6}
          height={size * 1.6}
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
}

// Generic hexagon grid component
interface HexagonGridProps<T> {
  data: T[];
  containerSize?: number;
  renderCell?: (item: T) => React.ReactNode;
  onCellClick?: (item: T) => void | Promise<void>;
}

function HexagonGrid<T>({ data, containerSize = 600, renderCell, onCellClick }: HexagonGridProps<T>) {
  // Create hexagonal grid with exact number of items
  const { hexagons, hexSize } = useMemo(() => {
    // Create a large spiral then slice to exact count
    const maxRadius = Math.ceil(Math.sqrt(data.length / 3)) + 1;
    const grid = new Grid(Hex, spiral({ radius: maxRadius }));
    const allHexes = Array.from(grid).slice(0, data.length);

    // Calculate actual bounds of hexagons
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;

    allHexes.forEach(hex => {
      minX = Math.min(minX, hex.x);
      maxX = Math.max(maxX, hex.x);
      minY = Math.min(minY, hex.y);
      maxY = Math.max(maxY, hex.y);
    });

    // Calculate size to fit container with padding for hexagon edges
    // Need to add 2 units to account for hexagon radius on each side
    const width = (maxX - minX) + 2;
    const height = (maxY - minY) + 2;
    const maxDimension = Math.max(width, height);
    // Add extra padding to ensure no cutoff
    const paddingFactor = 0.85; // Use 85% of container to ensure padding
    const calculatedHexSize = (containerSize * paddingFactor) / maxDimension;

    return {
      hexagons: allHexes.map((hex, index) => ({
        hex,
        data: data[index],
      })),
      hexSize: calculatedHexSize
    };
  }, [data, containerSize]);

  // Fixed viewBox to match container
  const viewBox = `-${containerSize / 2} -${containerSize / 2} ${containerSize} ${containerSize}`;

  return (
    <div className="bg-gray-800 rounded-lg p-4 shadow-2xl">
      <svg
        viewBox={viewBox}
        className="w-full"
        style={{ maxWidth: `${containerSize}px`, height: `${containerSize}px` }}
      >
        {hexagons.map(({ hex, data }, index) => (
          <Hexagon
            key={index}
            hex={hex}
            data={data}
            size={hexSize}
            renderContent={renderCell}
            onClick={onCellClick}
          />
        ))}
      </svg>
    </div>
  );
}

export default function Dev() {
  const [hexCount, setHexCount] = useState(61);

  // Generate mock data with the specified count
  const mockData = useMemo(() => {
    return Array.from({ length: hexCount }, (_, index) => generateMockData(index));
  }, [hexCount]);

  // Example render function for custom content
  const renderCell = (item: ReturnType<typeof generateMockData>) => (
    <div style={{ color: "white", fontSize: "12px", textAlign: "center" }}>
      <div style={{ fontWeight: "bold" }}>{item.label}</div>
      <div>{item.value}</div>
    </div>
  );

  // Example click handler
  const handleCellClick = async (item: ReturnType<typeof generateMockData>) => {
    console.log('Clicked hexagon:', item);
    alert(`Clicked: ${item.label} (value: ${item.value})`);
  };

  return (
    <div className="min-h-screen bg-gray-900 p-8">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-bold text-white mb-6">
          Hexagonal Grid - Honeycomb Spiral Layout POC
        </h1>

        <div className="mb-6 flex items-center gap-4">
          <label className="text-white">
            Number of Hexagons: {hexCount}
          </label>
          <input
            type="range"
            min="1"
            max="127"
            value={hexCount}
            onChange={(e) => setHexCount(Number(e.target.value))}
            className="w-64"
          />
        </div>

        <HexagonGrid
          data={mockData}
          containerSize={600}
          renderCell={renderCell}
          onCellClick={handleCellClick}
        />

        <div className="mt-6 grid grid-cols-5 gap-4">
          {Object.entries(typeColors).map(([type, color]) => (
            <div key={type} className="flex items-center gap-2">
              <div
                className="w-4 h-4 rounded"
                style={{ backgroundColor: color }}
              />
              <span className="text-white capitalize">{type}</span>
            </div>
          ))}
        </div>

        <div className="mt-4 text-gray-400 text-sm">
          <p>Hover over hexagons to see ring depth. Use the slider to adjust spiral radius.</p>
          <p>Each hexagon shows a label and random value (0-100).</p>
        </div>
      </div>
    </div>
  );
}