# PRU Savings & Compound Interest Calculator

A mobile-first web application for calculating compound savings and interest, built with React + Vite + TypeScript.

## Features

- **Savings Table**: Editable annual savings with year-by-year compound interest calculations
- **Summary Calculator**: Input annual savings, period, and interest rate to see total projections
- **Visual Analytics**: Pie chart showing savings vs interest breakdown
- **Mobile-First Design**: Optimized for mobile devices with a professional banking/finance theme

## Tech Stack

- React 19
- TypeScript
- Vite
- Recharts (for data visualization)

## Getting Started

### Installation

```bash
npm install
```

### Development

```bash
npm run dev
```

### Build

```bash
npm run build
```

## Calculation Formula

Uses the compound savings formula:

```
FV = A × ((1 + r)^n - 1) / r
```

Where:
- A = Annual savings
- r = Interest rate (decimal)
- n = Savings period (years)

## Disclaimer

The information shown is indicative and for illustration only. This calculator does not constitute financial advice or guarantees.
