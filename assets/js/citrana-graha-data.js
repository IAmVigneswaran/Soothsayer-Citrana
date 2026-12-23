/**
 * citrana-graha-data.js
 * Citrana • https://github.com/IAmVigneswaran/Soothsayer-Citrana
 * © 2026 Vigneswaran Rajkumar • Licensed under MIT License
 * The Grahas of the Graha Library — five pages of twelve, with their names and colours
 */
const CitranaGrahaData = (() => {
    /** To add or change a Graha: its abbreviation, as shown on the chart, then its name and colour. */
    const PAGES = [
        // Page 1: Navagrahas, Lagna, Maandi, and Custom
        {
            'Lg': { name: 'Lagna', color: '#000000' },
            'Su': { name: 'Sun', color: '#e2792e' },
            'Mo': { name: 'Moon', color: '#868484' },
            'Me': { name: 'Mercury', color: '#08b130' },
            'Ve': { name: 'Venus', color: '#eb539f' },
            'Ma': { name: 'Mars', color: '#da3b26' },
            'Ju': { name: 'Jupiter', color: '#ffa200' },
            'Sa': { name: 'Saturn', color: '#3274b5' },
            'Ra': { name: 'Rahu', color: '#4c4b4b' },
            'Ke': { name: 'Ketu', color: '#4c4b4b' },
            'Md': { name: 'Maandi', color: '#000000' },
            'Cu': { name: 'Custom', color: '#000000' }
        },
        // Page 2: Jaimini Karakas and special Lagnas
        {
            'AK': { name: 'AK', color: '#000000' },
            'AmK': { name: 'AmK', color: '#000000' },
            'BK': { name: 'BK', color: '#000000' },
            'MK': { name: 'MK', color: '#000000' },
            'PK': { name: 'PK', color: '#000000' },
            'GK': { name: 'GK', color: '#000000' },
            'DK': { name: 'DK', color: '#000000' },
            'AL': { name: 'AL', color: '#000000' },
            'UL': { name: 'UL', color: '#000000' },
            'KL': { name: 'KL', color: '#000000' },
            'HL': { name: 'HL', color: '#000000' },
            'SL': { name: 'SL', color: '#000000' }
        },
        // Page 3: Tamil
        {
            'ல': { name: 'லக்கினம்', color: '#000000' },
            'சூ': { name: 'சூரியன்', color: '#e2792e' },
            'சந்': { name: 'சந்திரன்', color: '#868484' },
            'பு': { name: 'புதன்', color: '#08b130' },
            'சுக்': { name: 'சுக்ரன்', color: '#eb539f' },
            'செவ்': { name: 'செவ்வாய்', color: '#da3b26' },
            'குரு': { name: 'குரு', color: '#ffa200' },
            'சனி': { name: 'சனி', color: '#3274b5' },
            'ரா': { name: 'ராகு', color: '#4c4b4b' },
            'கே': { name: 'கேது', color: '#4c4b4b' },
            'மா': { name: 'மாந்தி', color: '#000000' },
            'ப': { name: 'பயன்', color: '#000000' }
        },
        // Page 4: Hindi
        {
            'लग्न': { name: 'लग्न', color: '#000000' },
            'सूर्य': { name: 'सूर्य', color: '#e2792e' },
            'चंद्र': { name: 'चंद्र', color: '#868484' },
            'बुद्ध': { name: 'बुद्ध', color: '#08b130' },
            'शुक्र': { name: 'शुक्र', color: '#eb539f' },
            'मंगल': { name: 'मंगल', color: '#da3b26' },
            'गुरु': { name: 'गुरु', color: '#ffa200' },
            'शनि': { name: 'शनि', color: '#3274b5' },
            'राहु': { name: 'राहु', color: '#4c4b4b' },
            'केतु': { name: 'केतु', color: '#4c4b4b' },
            'मांदी': { name: 'मांदी', color: '#000000' },
            'कस': { name: 'कस्टम', color: '#000000' }
        },
        // Page 5: Upagrahas and the outer planets
        {
            'Dh': { name: 'Dhuma', color: '#000000' },
            'Vy': { name: 'Vyatipata', color: '#000000' },
            'Pv': { name: 'Parivesha', color: '#000000' },
            'Ic': { name: 'Indra Chapa', color: '#000000' },
            'Uk': { name: 'Upaketu', color: '#000000' },
            'Kl': { name: 'Kala', color: '#000000' },
            'Mr': { name: 'Mrityu', color: '#000000' },
            'Ap': { name: 'Ardha Prahara', color: '#000000' },
            'Yg': { name: 'Yama Ghantaka', color: '#000000' },
            'Ur': { name: 'Uranus', color: '#000000' },
            'Ne': { name: 'Neptune', color: '#000000' },
            'Pl': { name: 'Pluto', color: '#000000' }
        }
    ];

    /** Rahu and Ketu in each language, which can be linked to stay opposite each other. */
    const PARTNERS = {
        'Ra': 'Ke', 'Ke': 'Ra',
        'ரா': 'கே', 'கே': 'ரா',
        'राहु': 'केतु', 'केतु': 'राहु'
    };

    return { PAGES, PARTNERS };
})();
