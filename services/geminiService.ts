import { GoogleGenAI, Type } from "@google/genai";
import { BoundingBox, Version } from "../types";

// Helper to remove data URL prefix for API calls
const stripBase64 = (dataUrl: string) => dataUrl.split(',')[1];

const getAI = () => new GoogleGenAI({ apiKey: process.env.API_KEY });

/**
 * 1. Auto-detect retouch points
 * Uses gemini-3-flash-preview for reasoning and spatial understanding
 */
export const detectRetouchPoints = async (imageBase64: string): Promise<{ box: number[], label: string }[]> => {
  const ai = getAI();
  
  // Clean base64
  const data = stripBase64(imageBase64);

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: {
      parts: [
        { inlineData: { mimeType: 'image/jpeg', data: data } },
        { text: "Analyze this portrait as a professional photo retoucher. Identify 3-5 key areas that need retouching (e.g., stray hairs, skin blemishes, lighting adjustments, clothing wrinkles). Return a JSON object with a list of items, each having a 'label' (suggested prompt) and a 'box' array [ymin, xmin, ymax, xmax] (normalized 0-1000 coordinates)." }
      ]
    },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                box: { type: Type.ARRAY, items: { type: Type.NUMBER } }
              }
            }
          }
        }
      }
    }
  });

  try {
    const result = JSON.parse(response.text || "{}");
    return result.items || [];
  } catch (e) {
    console.error("Failed to parse AI detection", e);
    return [];
  }
};

/**
 * 2. Refine a single prompt
 * Uses gemini-3-flash-preview
 */
export const refinePrompt = async (originalPrompt: string): Promise<string> => {
  const ai = getAI();
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `Rewrite the following photo retouching instruction to be more precise, professional, and suitable for an AI image editor: "${originalPrompt}". Keep it concise.`,
  });
  return response.text?.trim() || originalPrompt;
};

/**
 * 3. Generate Next Version (Low Res Preview)
 * Uses gemini-2.5-flash-image
 */
export const generateRetouchPreview = async (
  originalImageBase64: string,
  historyVersions: Version[],
  annotatedSchematicBase64: string, // The Original with red boxes drawn on it
  currentInstructions: BoundingBox[]
): Promise<{ imageBase64: string, summary: string }> => {
  const ai = getAI();

  // Prepare History Context
  let historyText = "History of changes:\n";
  const validHistory = historyVersions.filter(v => !v.ignored);
  
  validHistory.forEach((v, i) => {
    historyText += `Step ${i + 1}: ${v.instructions.map(inst => inst.prompt).join(", ")}\n`;
  });

  // Prepare Instruction List associated with the numbers in the schematic
  let currentStepText = "Current Step Instructions (Map to the numbered boxes in the schematic image):\n";
  currentInstructions.forEach((inst, index) => {
    currentStepText += `Box #${index + 1}: ${inst.prompt}\n`;
  });

  const prompt = `
    You are an expert photo retoucher. 
    Task: Apply the requested retouching edits to the portrait.
    
    Inputs provided:
    1. The ORIGINAL image (reference).
    2. A SCHEMATIC image (Original with red bounding boxes and numbers).
    3. History of previous edits applied (text description).
    4. Current instructions matching the numbered boxes in the schematic.

    ${historyText}
    
    ${currentStepText}

    Please generate the retouched image. Focus strictly on the requested changes while maintaining the subject's identity and natural look.
  `;

  // Construction parts
  // We provide the Original and the Annotated Schematic.
  // Note: gemini-2.5-flash-image is good, but for complex following, we give it clear visual cues.
  const parts = [
    { text: prompt },
    { inlineData: { mimeType: 'image/jpeg', data: stripBase64(originalImageBase64) } }, // Original
    { inlineData: { mimeType: 'image/png', data: stripBase64(annotatedSchematicBase64) } } // Schematic
  ];

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: { parts },
      config: {
        // gemini-2.5-flash-image doesn't support responseSchema, but we just need the image.
      }
    });

    // Extract Image
    let resultImage = "";
    const candidates = response.candidates;
    if (candidates && candidates.length > 0) {
      for (const part of candidates[0].content.parts) {
        if (part.inlineData) {
          resultImage = part.inlineData.data;
          break; // Found image
        }
      }
    }

    if (!resultImage) {
      throw new Error("No image generated.");
    }

    return {
      imageBase64: resultImage,
      summary: currentInstructions.map(i => i.prompt).join(", ")
    };
  } catch (error) {
    console.error("Generation failed", error);
    throw error;
  }
};

/**
 * 4. Export High Res
 * Uses gemini-3-pro-image-preview
 */
export const generateHighResExport = async (
  originalImageBase64: string,
  historyVersions: Version[],
): Promise<string> => {
  const ai = getAI();

  // Summarize all active changes
  const allPrompts = historyVersions
    .filter(v => !v.ignored)
    .flatMap(v => v.instructions.map(i => i.prompt));
  
  const finalPrompt = `
    Apply the following list of retouching edits to the provided original image. 
    Output a high-quality, high-resolution result.
    
    Edits to apply:
    ${allPrompts.map(p => `- ${p}`).join("\n")}
  `;

  const response = await ai.models.generateContent({
    model: 'gemini-3-pro-image-preview',
    contents: {
      parts: [
        { text: finalPrompt },
        { inlineData: { mimeType: 'image/jpeg', data: stripBase64(originalImageBase64) } }
      ]
    },
    config: {
        imageConfig: {
            imageSize: "2K"
        }
    }
  });

  // Extract Image
  let resultImage = "";
  const candidates = response.candidates;
    if (candidates && candidates.length > 0) {
      for (const part of candidates[0].content.parts) {
        if (part.inlineData) {
          resultImage = part.inlineData.data;
          break; // Found image
        }
      }
    }

  if (!resultImage) throw new Error("High res generation failed");
  return resultImage;
};
