export type MortgageApplication = {
  propertyValue: number;
  deposit: number;
  mortgageTermYears: number;
  applicantIncome: number;
};

export const purchaseApplication: MortgageApplication = {
  propertyValue: 325000,
  deposit: 65000,
  mortgageTermYears: 30,
  applicantIncome: 82000
};

export const updatedPurchaseApplication: MortgageApplication = {
  propertyValue: 375000,
  deposit: 95000,
  mortgageTermYears: 25,
  applicantIncome: 90000
};
