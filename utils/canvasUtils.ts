import { BoundingBox, Dimensions } from "../types";

export const drawSchematic = async (
  imageSrc: string,
  boxes: BoundingBox[],
  dims: Dimensions
): Promise<string> => {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    canvas.width = dims.width;
    canvas.height = dims.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return resolve('');

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      // 1. Draw Original Image
      ctx.drawImage(img, 0, 0, dims.width, dims.height);

      // 2. Draw Boxes and Numbers
      ctx.lineWidth = 4; // Thicker for AI visibility
      ctx.strokeStyle = '#ef4444'; // Red-500
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 24px Arial';

      boxes.forEach((box, index) => {
        // Box
        ctx.beginPath();
        ctx.rect(box.x, box.y, box.width, box.height);
        ctx.stroke();

        // Label Tag
        const tagSize = 30;
        ctx.fillRect(box.x, box.y - tagSize, tagSize, tagSize);
        ctx.fillStyle = 'white';
        ctx.fillText(`${index + 1}`, box.x + 8, box.y - 6);
        ctx.fillStyle = '#ef4444'; // Reset for next box
      });

      resolve(canvas.toDataURL('image/png'));
    };
    img.src = imageSrc;
  });
};

export const normalizeRect = (
  box: number[], // [ymin, xmin, ymax, xmax] 0-1000
  width: number,
  height: number
): { x: number, y: number, w: number, h: number } => {
  const [ymin, xmin, ymax, xmax] = box;
  return {
    y: (ymin / 1000) * height,
    x: (xmin / 1000) * width,
    h: ((ymax - ymin) / 1000) * height,
    w: ((xmax - xmin) / 1000) * width
  };
};

export const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = error => reject(error);
  });
};

export const loadImage = (src: string): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
};
