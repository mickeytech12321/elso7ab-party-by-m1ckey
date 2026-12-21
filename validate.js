const fs = require('fs');
const content = fs.readFileSync('data/trivia-content.ts', 'utf8');

// Find each a: 'value' followed by accepted: [...] on next lines
// Use regex to find all a-accepted pairs
let pairs = content.match(/a: '([^']+)'[\s\S]*?accepted: .*?\n/mg);

console.log('Total a-accepted pairs found:', pairs ? pairs.length : 0);
let mismatches = 0;
for (let i = 0; i < (pairs ? pairs.length : 0); i++) {
  let p = pairs[i];
  let aMatch = p.match(/a: '([^']+)'/);
  let accMatch = p.match(/accepted: .\[([^\]]+)\]/);
  let aVal = aMatch ? aMatch[1] : 'N/A';
  let accText = accMatch ? accMatch[1] : '';
  let firstAccepted = accText.split(',')[0].trim();
  let match = aVal === firstAccepted ? 'OK' : 'MISMATCH';
  if (match === 'MISMATCH') {
    mismatches++;
    console.log(`Pair ${i+1}: MISMATCH a=${aVal} firstAccepted=${firstAccepted}`);
  } else if (i < 10) {
    console.log(`Pair ${i+1}: ${match} a=${aVal} firstAccepted=${firstAccepted}`);
  }
}
console.log(`\nTotal mismatches: ${mismatches} out of ${pairs ? pairs.length : 0} pairs`);

// Also check accepted array lengths (max 3)
let accLenMatches = content.match(/accepted: .\[([^\]]+)\]/g);
console.log('\nTotal accepted array declarations:', accLenMatches ? accLenMatches.length : 0);
if (accLenMatches) {
  let longOnes = accLenMatches.filter(m => {
    // count commas inside brackets
    let inner = m.match(/\[(.+)\]/);
    if (inner) {
      let items = inner[1].split(',');
      return items.length > 3;
    }
    return false;
  });
  console.log('Accepted arrays with >3 entries:', longOnes.length);
}

// Check question count per pack manually
let packRegex = /id: 'trivia-[a-z]+'[\s\S]*?questions: \[/g;
let packs = content.match(packRegex);
console.log('\nPack blocks found:', packs ? packs.length : 0);

// Estimate questions per pack by counting q: lines between pack starts
let qAll = (content.match(/q: '.*?'/g) || []).length;
console.log('Total q: lines:', qAll);
console.log('Expected per pack if 4 packs:', qAll / 4);