import { MealAnalysisResult } from "../types";

export const fetchProductByBarcode = async (barcode: string): Promise<MealAnalysisResult | null> => {
  try {
    const response = await fetch(`https://world.openfoodfacts.org/api/v0/product/${barcode}.json`);
    if (!response.ok) return null;

    const data = await response.json();
    
    if (data.status === 1 && data.product) {
      const product = data.product;
      const name = product.product_name || "Unknown Product";
      
      const nutriments = product.nutriments || {};

      // Values per 100g
      const cals100g = nutriments['energy-kcal_100g'] || nutriments['energy-kcal'] || 0;
      const prot100g = nutriments['proteins_100g'] || nutriments['proteins'] || 0;
      const carbs100g = nutriments['carbohydrates_100g'] || nutriments['carbohydrates'] || 0;
      const fat100g = nutriments['fat_100g'] || nutriments['fat'] || 0;
      
      // Default to 100g or serving quantity
      let weightGrams = 100;
      if (product.serving_quantity) {
          weightGrams = parseFloat(product.serving_quantity);
      }

      const ratio = weightGrams / 100;

      return {
        foodName: name,
        calories: Math.round(cals100g * ratio),
        protein: Math.round(prot100g * ratio),
        carbs: Math.round(carbs100g * ratio),
        fat: Math.round(fat100g * ratio),
        weightGrams: weightGrams
      };
    }
    return null;
  } catch (error) {
    console.error("Error fetching product:", error);
    return null;
  }
};
