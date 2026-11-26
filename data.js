const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const PROJECTS = {
  mensa: {
    name: 'Mensa•49', watts: 247, kw: 0.247, investedGross: 12241.32, investedNet: 10374.00,
    pricePerKw: 49560.00, tariff: 5.84, p90PerKw: 1250, xirrCalc12m: 11.77,
    calc12mUnitsPerKw: 1244.32, calc12mCreditsPerKw: 7267.00,
    seasonalMultipliers: [0.95, 1.02, 1.27, 1.24, 1.02, 0.96, 0.78, 0.85, 0.90, 1.07, 0.99, 0.95],
    buybackPerKw: [46564, 44556, 42375, 40015, 37456, 34685, 31654, 28344, 24722, 20759, 16401, 11608, 6330, 511, 0],
    securedPerKw: [937.50, 928.22, 919.03, 909.93, 900.92, 892.00, 883.17, 874.42, 865.77, 857.19, 848.71, 840.30, 831.98, 823.75, 815.59]
  },
  parker: {
    name: 'Parker•110', watts: 419, kw: 0.419, investedGross: 20765.64, investedNet: 17598.00,
    pricePerKw: 49560.00, tariff: 5.51, p90PerKw: 1300, xirrCalc12m: 11.51,
    calc12mUnitsPerKw: 1294.09, calc12mCreditsPerKw: 7130.00,
    seasonalMultipliers: [1.03, 1.08, 1.27, 1.29, 1.32, 0.87, 0.62, 0.75, 0.87, 0.99, 0.99, 0.93],
    buybackPerKw: [46956, 45131, 43153, 41018, 38708, 36214, 33490, 30521, 27278, 23737, 19847, 15575, 10877, 5705, 0],
    securedPerKw: [975, 965, 956, 946, 937, 928, 918, 909, 900, 891, 883, 874, 865, 857, 848]
  }
};

const BILL_LEDGER = [
  { paidDate: '17 Nov 2026', monthGroup: 'Nov 2026', billDate: '02-11-2026', usn: '100541525', holder: 'C JYOTHIMAYEE', billAmt: 129.00, creditsUsed: 129.00, netPaid: 0.00, bbpsId: '1YVXN2O3OI9A45RN', refId: 'SNGRD20A788805909C674F5DAEB63212153', razorpayId: 'Fully Covered', url: '#' },
  { paidDate: '17 Nov 2026', monthGroup: 'Nov 2026', billDate: '02-11-2026', usn: '111398782', holder: 'C JYOTHI MAYEE', billAmt: 1403.00, creditsUsed: 68.10, netPaid: 1334.90, bbpsId: '27WWXW623NUPQTD5', refId: 'SNGRD939AC8A63EA4051C11FDFF63212154', razorpayId: 'pay_U1J8HPWfOpdTFP', url: '#' },
  { paidDate: '23 Oct 2026', monthGroup: 'Oct 2026', billDate: '03-10-2026', usn: '100541525', holder: 'C JYOTHIMAYEE', billAmt: 82.00, creditsUsed: 82.00, netPaid: 0.00, bbpsId: '099LU60YRD3QDY4J', refId: 'SNGRDFC17FE0AD9CE2EBFDCE7D762962048', razorpayId: 'Fully Covered', url: '#' },
  { paidDate: '23 Oct 2026', monthGroup: 'Oct 2026', billDate: '03-10-2026', usn: '111398782', holder: 'C JYOTHI MAYEE', billAmt: 844.00, creditsUsed: 139.71, netPaid: 704.29, bbpsId: '0KGMAPWQP0BFX9RO', refId: 'SNGRD53746837182C92DA23768062962048', razorpayId: 'pay_TrOeZiKtdKtVOO', url: '#' },
  { paidDate: '17 Sep 2026', monthGroup: 'Sep 2026', billDate: '03-09-2026', usn: '100541525', holder: 'C JYOTHIMAYEE', billAmt: 98.00, creditsUsed: 98.00, netPaid: 0.00, bbpsId: '0D5NQIQFC7QWWSUK', refId: 'SNGRD793BC408C9CF3746D5A68962601843', razorpayId: 'Fully Covered', url: '#' },
  { paidDate: '17 Sep 2026', monthGroup: 'Sep 2026', billDate: '03-09-2026', usn: '111398782', holder: 'C JYOTHI MAYEE', billAmt: 862.00, creditsUsed: 76.15, netPaid: 785.85, bbpsId: '27V3OX4Q52UKNH3D', refId: 'SNGRD19278836AE6200A4EDE78862601844', razorpayId: 'pay_Td7IfJiPrxUBe1', url: '#' },
  { paidDate: '13 Aug 2026', monthGroup: 'Aug 2026', billDate: '04-08-2026', usn: '100541525', holder: 'C JYOTHIMAYEE', billAmt: 88.00, creditsUsed: 88.00, netPaid: 0.00, bbpsId: '2NDX5WLNRIWT41K8', refId: 'SNGRD36CA92493800C2C81DCAED62251200', razorpayId: 'Fully Covered', url: '#' },
  { paidDate: '13 Aug 2026', monthGroup: 'Aug 2026', billDate: '04-08-2026', usn: '111398782', holder: 'C JYOTHI MAYEE', billAmt: 832.00, creditsUsed: 22.23, netPaid: 809.77, bbpsId: '18GK9RQA9LLZPZMH', refId: 'SNGRD322E160E2C92935B3AFEB162251200', razorpayId: 'pay_TP9jOFPH0mwkYw', url: '#' }
];
