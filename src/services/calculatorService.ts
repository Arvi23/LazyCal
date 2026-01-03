import { MacroGoals, UserProfile } from "../types";

export const calculateMacros = (profile: UserProfile): MacroGoals => {
    const { weight, height, age, gender, activity, goal, formula } = profile;

    // 1. BMR Calculation
    let bmr = 0;
    if (formula === 'mifflin') {
        // Mifflin-St Jeor
        bmr = (10 * weight) + (6.25 * height) - (5 * age);
        bmr += gender === 'male' ? 5 : -161;
    } else {
        // Harris-Benedict (Revised)
        if (gender === 'male') {
            bmr = 88.362 + (13.397 * weight) + (4.799 * height) - (5.677 * age);
        } else {
            bmr = 447.593 + (9.247 * weight) + (3.098 * height) - (4.330 * age);
        }
    }

    // 2. TDEE Calculation
    // Activity is passed as the actual multiplier (1.2, 1.375, etc.) from the frontend
    const tdee = bmr * activity;

    // 3. Goal Adjustment
    let targetCalories = tdee;
    if (goal === 'cut') targetCalories -= 500;
    else if (goal === 'bulk') targetCalories += 300;
    // maintain = tdee

    targetCalories = Math.round(targetCalories);

    // 4. Macro Split (Default Balanced: 30P / 35C / 35F usually, or 30/40/30)
    // Let's use a standard bodybuilding split:
    // Protein: 2g per kg of bodyweight (good baseline) or 30%
    // Fat: 0.8g per kg or 25%
    // Carbs: Remainder

    // Simple percentages for stability
    // Cut: Higher Protein (40%), Mod Fat (30%), Low Carb (30%)
    // Bulk: Mod Protein (30%), Mod Fat (25%), High Carb (45%)
    // Maintain: Balanced (30% P, 35% C, 35% F)

    let pRatio = 0.3, cRatio = 0.35, fRatio = 0.35;

    if (goal === 'cut') {
        pRatio = 0.4;
        cRatio = 0.3; // Lower carbs
        fRatio = 0.3;
    } else if (goal === 'bulk') {
        pRatio = 0.3;
        cRatio = 0.45; // Higher carbs
        fRatio = 0.25;
    }

    const protein = Math.round((targetCalories * pRatio) / 4);
    const carbs = Math.round((targetCalories * cRatio) / 4);
    const fat = Math.round((targetCalories * fRatio) / 9);

    return {
        calories: targetCalories,
        protein,
        carbs,
        fat
    };
};
