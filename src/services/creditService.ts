import CryptoJS from 'crypto-js';

const CREDIT_KEY = 'lc_credits_secure';
// A static secret key for basic obfuscation. 
// In a real app, this should be more complex or server-managed, 
// but for a local-first app, this prevents simple LocalStorage edits.
const SECRET_KEY = "LazyCal_Secret_Salt_2026";

interface CreditState {
    balance: number;
    lastAdWatch: string | null;
}

export const getCreditBalance = (): number => {
    try {
        const raw = localStorage.getItem(CREDIT_KEY);
        if (!raw) {
            // New user bonus
            updateCreditBalance(10);
            return 10;
        }

        const bytes = CryptoJS.AES.decrypt(raw, SECRET_KEY);
        const decrypted = bytes.toString(CryptoJS.enc.Utf8);
        const state: CreditState = JSON.parse(decrypted);
        return state.balance;
    } catch (e) {
        console.error("Credit verification failed, resetting", e);
        updateCreditBalance(5); // Reset to base amount on error
        return 5;
    }
};

export const updateCreditBalance = (newBalance: number) => {
    const state: CreditState = {
        balance: newBalance,
        lastAdWatch: new Date().toISOString()
    };
    const ciphertext = CryptoJS.AES.encrypt(JSON.stringify(state), SECRET_KEY).toString();
    localStorage.setItem(CREDIT_KEY, ciphertext);
};

export const deductCredit = (): boolean => {
    const current = getCreditBalance();
    if (current > 0) {
        updateCreditBalance(current - 1);
        return true;
    }
    return false;
};

export const addCredits = (amount: number) => {
    const current = getCreditBalance();
    updateCreditBalance(current + amount);
};
