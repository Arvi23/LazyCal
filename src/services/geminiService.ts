import { GoogleGenAI, Type } from "@google/genai";
import { MealAnalysisResult } from "../types";

// Helper to get API Key (User provided > Environment)
const getApiKey = (): string => {
  const storedKey = localStorage.getItem('lazycal_api_key');
  if (storedKey) return storedKey;

  // Fallback to process.env if available (safe check for browser environments)
  if (typeof process !== 'undefined' && process.env && process.env.API_KEY) {
    return process.env.API_KEY;
  }
  return "";
};

// Helper to convert File to base64
const fileToGenerativePart = async (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      const base64Data = base64String.split(',')[1];
      resolve(base64Data);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

export const analyzeMealImage = async (imageFile: File, userContext?: string): Promise<MealAnalysisResult> => {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error("API Key is missing. Please go to Settings and add your Gemini API Key.");

  const ai = new GoogleGenAI({ apiKey });
  const base64Data = await fileToGenerativePart(imageFile);

  let promptText = `You are an expert nutritionist. Analyze this food image. 
  Identify the main dish, estimate its weight in grams, and calculate the total calories, protein, carbohydrates, and fat.
  Be conservative but realistic with portion sizes.`;

  if (userContext) {
    promptText += `\n\nAdditional user context provided (take this into account for ingredients or portion size): "${userContext}"`;
  }

  promptText += `\n\nReturn a JSON object.`;

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: imageFile.type,
            data: base64Data
          }
        },
        {
          text: promptText
        }
      ]
    },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          foodName: { type: Type.STRING, description: "Short, descriptive name of the food" },
          calories: { type: Type.NUMBER, description: "Total estimated calories" },
          protein: { type: Type.NUMBER, description: "Total estimated protein in grams" },
          carbs: { type: Type.NUMBER, description: "Total estimated carbohydrates in grams" },
          fat: { type: Type.NUMBER, description: "Total estimated fat in grams" },
          weightGrams: { type: Type.NUMBER, description: "Estimated weight in grams" },
        },
        required: ["foodName", "calories", "protein", "carbs", "fat", "weightGrams"],
      }
    }
  });

  const text = response.text;
  if (!text) throw new Error("No response from AI");

  return JSON.parse(text) as MealAnalysisResult;
};

export const readBarcodeFromImage = async (imageFile: File): Promise<string | null> => {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error("API Key is missing. Please go to Settings and add your Gemini API Key.");

  const ai = new GoogleGenAI({ apiKey });
  const base64Data = await fileToGenerativePart(imageFile);

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: imageFile.type,
            data: base64Data
          }
        },
        {
          text: `Locate the barcode in this image and return ONLY the digits. 
          If there is no clear barcode, return "null". 
          Do not include any other text or explanation.`
        }
      ]
    },
    config: {
      temperature: 0, // Low temperature for precision
    }
  });

  const text = response.text?.trim();
  if (!text || text.toLowerCase() === 'null') return null;

  const digits = text.replace(/\D/g, '');
  return digits.length > 0 ? digits : null;
};

export const analyzeMealText = async (description: string): Promise<MealAnalysisResult> => {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error("API Key is missing. Please go to Settings and add your Gemini API Key.");

  const ai = new GoogleGenAI({ apiKey });

  const promptText = `You are an expert nutritionist. Analyze this meal description: "${description}".
  Identify the main food items, estimate the total weight in grams (if not specified, assume standard serving sizes), and calculate total calories, protein, carbohydrates, and fat.
  Be conservative but realistic.
  
  Return a JSON object.`;

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: {
      parts: [
        {
          text: promptText
        }
      ]
    },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          foodName: { type: Type.STRING, description: "Short, descriptive name of the food" },
          calories: { type: Type.NUMBER, description: "Total estimated calories" },
          protein: { type: Type.NUMBER, description: "Total estimated protein in grams" },
          carbs: { type: Type.NUMBER, description: "Total estimated carbohydrates in grams" },
          fat: { type: Type.NUMBER, description: "Total estimated fat in grams" },
          weightGrams: { type: Type.NUMBER, description: "Estimated weight in grams" },
        },
        required: ["foodName", "calories", "protein", "carbs", "fat", "weightGrams"],
      }
    }
  });

  const text = response.text;
  if (!text) throw new Error("No response from AI");

  return JSON.parse(text) as MealAnalysisResult;
};