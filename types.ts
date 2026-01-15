export interface BoundingBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  prompt: string;
}

export interface Version {
  id: string;
  timestamp: number;
  imageUrl: string; // The result of this version
  base64Data?: string; // Stored for API context
  instructions: BoundingBox[]; // The inputs used to create this version
  summary: string; // Summary of changes
  ignored: boolean; // If true, skipped in history context
}

export interface Dimensions {
  width: number;
  height: number;
}
