const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const DEFAULT_MULTIPLIERS = [0.98, 1.05, 1.25, 1.27, 1.20, 0.90, 0.70, 0.78, 0.88, 1.02, 0.99, 0.98];

// Add your Google Cloud OAuth 2.0 Web Client ID here to enable 1-click Google Sign-In
// Authorized JavaScript origin: vamshicherala.github.io
const GOOGLE_CLIENT_ID = '719392822228-7s5li9uc14tk077s070ulv1jaqbd02a0.apps.googleusercontent.com';

const DEMO_PORTFOLIO = {
  user: { name: 'Demo User', email: 'demo@solartracker.app', utility: 'TSSPDCL' },
  projects: [
    {
      id: 'proj_demo_1',
      name: 'SolarGrid•Alpha',
      location: 'Pune, MH',
      host: 'Sample Housing Society',
      developer: 'Sample Solar LLP',
      receiptId: 'DEMO-001',
      reservedDate: 'Jul 2026',
      watts: 250,
      kw: 0.25,
      investedGross: 12390.00,
      investedNet: 10500.00,
      pricePerKw: 49560.00,
      tariff: 5.80,
      p90PerKw: 1250,
      tenureMonths: 168,
      xirrTarget: 11.50,
      color: '#F59E0B',
      seasonalMultipliers: [0.95, 1.02, 1.27, 1.24, 1.02, 0.96, 0.78, 0.85, 0.90, 1.07, 0.99, 0.95],
      buybackPerKw: [46564, 44556, 42375, 40015, 37456, 34685, 31654, 28344, 24722, 20759, 16401, 11608, 6330, 511, 0],
      securedPerKw: [937.5, 928.2, 919.0, 909.9, 900.9, 892.0, 883.2, 874.4, 865.8, 857.2, 848.7, 840.3, 832.0, 823.7, 815.6]
    },
    {
      id: 'proj_demo_2',
      name: 'SolarGrid•Beta',
      location: 'Thane, MH',
      host: 'Green Park CHS',
      developer: 'Sample Energy Pvt Ltd',
      receiptId: 'DEMO-002',
      reservedDate: 'Nov 2026',
      watts: 400,
      kw: 0.40,
      investedGross: 19824.00,
      investedNet: 16800.00,
      pricePerKw: 49560.00,
      tariff: 5.50,
      p90PerKw: 1300,
      tenureMonths: 180,
      xirrTarget: 11.50,
      color: '#10B981',
      seasonalMultipliers: [1.03, 1.08, 1.27, 1.29, 1.32, 0.87, 0.62, 0.75, 0.87, 0.99, 0.99, 0.93],
      buybackPerKw: [46956, 45131, 43153, 41018, 38708, 36214, 33490, 30521, 27278, 23737, 19847, 15575, 10877, 5705, 0],
      securedPerKw: [975, 965, 956, 946, 937, 928, 918, 909, 900, 891, 883, 874, 865, 857, 848]
    }
  ],
  bills: [
    { paidDate: '17 Nov 2026', monthGroup: 'Nov 2026', billDate: '02-11-2026', usn: '100001001', holder: 'Demo Account 1', billAmt: 130.00, creditsUsed: 130.00, netPaid: 0.00, bbpsId: 'DEMO-BBPS-04', razorpayId: 'Fully Covered' },
    { paidDate: '17 Nov 2026', monthGroup: 'Nov 2026', billDate: '02-11-2026', usn: '100002002', holder: 'Demo Account 2', billAmt: 1200.00, creditsUsed: 180.00, netPaid: 1020.00, bbpsId: 'DEMO-BBPS-03', razorpayId: 'UPI Demo' },
    { paidDate: '20 Oct 2026', monthGroup: 'Oct 2026', billDate: '03-10-2026', usn: '100002002', holder: 'Demo Account 2', billAmt: 950.00, creditsUsed: 215.00, netPaid: 735.00, bbpsId: 'DEMO-BBPS-02', razorpayId: 'UPI Demo' },
    { paidDate: '15 Sep 2026', monthGroup: 'Sep 2026', billDate: '03-09-2026', usn: '100001001', holder: 'Demo Account 1', billAmt: 110.00, creditsUsed: 110.00, netPaid: 0.00, bbpsId: 'DEMO-BBPS-01', razorpayId: 'Fully Covered' }
  ]
};
