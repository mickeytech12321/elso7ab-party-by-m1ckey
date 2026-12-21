const fs = require('fs');
const content = fs.readFileSync('data/trivia-content.ts', 'utf8');

// 1. Check 4 pack IDs
let packIds = content.match(/id: 'trivia-[a-z]+'/g);
console.log('Pack IDs count:', packIds ? packIds.length : 0);
if(packIds) packIds.forEach(p => console.log(' -', p));

// 2. Check 80 q: lines  
let qCount = (content.match(/q: '/g) || []).length;
console.log('\nTotal q: lines:', qCount, '(expected 80)');

// 3. Check each question: a line followed by accepted: ['first', ...]
// Use a simple line-by-line scan to verify accepted[0] === a
let lines = content.split('\n');
let qaOk = 0;
let qaFail = 0;
let inQBlock = false;
let currentA = '';
let currentAcceptedFirst = '';

for(let i=0; i<lines.length; i++) {
  let line = lines[i];
  // Detect start of a question (q: line)
  if(line.startsWith("q: '")) {
    inQBlock = true;
    currentA = '';
    currentAcceptedFirst = '';
  }
  if(inQBlock) {
    // Capture a: value
    if(line.startsWith("a: '")) {
      let aMatch = line.match(/a: '(.+?)'\)/);
      if(aMatch) currentA = aMatch[1];
    }
    // Capture accepted: first element
    if(line.startsWith("accepted: ")) {
      let accMatch = line.match(/accepted: .\['(.+?)'/);
      if(accMatch) {
        currentAcceptedFirst = accMatch[1];
        // Check if first accepted equals a
        if(currentA && currentAcceptedFirst && currentA === currentAcceptedFirst) {
          qaOk++;
        } else if(currentA) {
          qaFail++;
          console.log('MISMATCH at question near line', i+1, 
            'a:', currentA, 'firstAccepted:', currentAcceptedFirst);
        }
      }
    }
    // If we hit next question or end of file, reset
    if(i === lines.length - 1 || (lines[i+1] && lines[i+1].startsWith("q: '"))) {
      inQBlock = false;
    }
  }
}
console.log('\naccepted[0] === a check:');
console.log(' PASS:', qaOk, 'FAIL:', qaFail);

// 4. Check total questions by counting complete question blocks (q: a: accepted: groups)
let questionBlocks = 0;
let inBlock = false;
for(let i=0; i<lines.length; i++) {
  if(lines[i].startsWith("q: '")) inBlock = true;
  if(inBlock && lines[i].startsWith("a: '")) {
    // check if next line has accepted
    if(i+1 < lines.length && lines[i+1].startsWith("accepted:")) {
      questionBlocks++;
    }
  }
}
console.log('\nDetected question blocks (q+a+accepted):', questionBlocks, '(expected 80)');

// 5. Check hints count  
let hintLines = (content.match(/hint: '.*?'/g) || []).length;
console.log('\nHint lines found:', hintLines, '(roughly half of 80 = ~40)');

// 6. Check accepted array sizes (max 3 entries)
let acceptedArrays = (content.match(/accepted: .\['[^']+(,[^']+)'{0,2}\[/g) || []).length;
console.log('Accepted array patterns roughly counted');

// Summary
console.log('\n=== SUMMARY ===');
console.log('File: data/trivia-content.ts');
console.log('Packs:', packIds ? packIds.length : 0, '(expected 4)');
console.log('Questions total:', qCount, '(expected 80)');
console.log('accepted[0] === a:', qaFail === 0 ? 'ALL OK' : 'SOME FAIL');
console.log('Question blocks detected:', questionBlocks, '(expected 80)');
console.log('Hints count:', hintLines, '(target ~40)');