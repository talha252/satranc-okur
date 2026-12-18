/** Offsets address the original JS string, including combining marks and emoji. */
export type Mention = {
  label: string;
  white: string;
  black: string;
  whiteGiven?: string;
  blackGiven?: string;
  year?: number;
  date?: string;
  result?: string;
  event?: string;
  unordered?: boolean;
  fen?: string;
  index: number;
  end: number;
};

// When only one comma follows a plain pair, it belongs to the event.
// For instance "Karpov - Timman, Plovdiv 1983" has no given names.
const space = /[^\S\r\n]/.source;
const token = /(?:N\.N\.|(?:\p{Lu}['’])?\p{Lu}[\p{L}\p{M}]{1,44}(?:-\p{Lu}[\p{L}\p{M}]{1,44})?\d?)/u.source;
const surname = String.raw`(?:(?:van|von|de|del|der|la|dos)${space}+){0,2}${token}(?:${space}+(?:(?:de|del|la)${space}+)?${token}){0,2}`;
const first = String.raw`(?:${token}|\p{Lu}\.?)`;
const given = String.raw`,${space}*${first}(?:${space}+${first}){0,2}`;
const dash = String.raw`${space}*[-‐‑‒–—−]${space}*`;
const pair = new RegExp(
  String.raw`(?<![\p{L}\p{M}\d])(?:(${surname})(${given})${dash}(${surname})(${given})|(${surname})${dash}(${surname}))(?![\p{L}\p{M}\d])`, 'gu'
);
const versus = new RegExp(
  String.raw`(?<![\p{L}\p{M}])(${token})${space}+ile${space}+(?:Dr\.${space}*)?(${token})(?=(?:[’'](?:ın|in|un|ün))?${space}+((?:1[5-9]|20)\d{2})(?!\d))`, 'gu'
);
const result = /^(1\s*-\s*0|0\s*-\s*1|(?:1\/2|½)\s*-\s*(?:1\/2|½))(?=$|[\s,;.)])/;
const rightGiven = new RegExp('^' + given + '(?=,\\s*(?:1|0|½)\\s*(?:[-–—−]|/2))', 'u');
const year = /(?:^|[\s,(])((?:1[5-9]|20)\d{2})(?!\d)/;
const reject = /^(?:Beyaz|Siyah|White|Black|Satranç|Caro|Nimzo|Şah|Vezir|At|Fil|Kale|Piyon|Diyagram|Elo|Örnek|Oyun|[A-Z]{2,})$/;

export function citationDetails(source: string): Partial<Mention> {
  // Read one short citation, never a following sentence, PGN tag or variation.
  let tail = source.replace(/^[\t (*_,:]+/, '').split(/[\r\n{}()[\];\0]|[.!?](?=\s|$)/, 1)[0]
    .replace(/[–—−]/g, '-').replace(/[*_]/g, '').trim();
  const info: Partial<Mention> = {};
  const outcome = tail.match(result);
  if (outcome) {
    info.result = outcome[1].replace(/\s/g, '').replace(/½/g, '1/2');
    tail = tail.slice(outcome[0].length).replace(/^[\s,]+/, '');
  }
  const fullDate=tail.match(/(?:^|[\s,])((?:1[5-9]|20)\d\d|\d{1,2})[./-](\d{1,2})[./-]((?:1[5-9]|20)\d\d|\d{1,2})(?!\d)/);
  if(fullDate){
    const [,a,m,b]=fullDate;
    const [y,d]=a.length===4?[a,b]:[b,a];
    if(y.length===4 && +m>0 && +m<=12 && +d>0 && +d<=new Date(Date.UTC(+y,+m,0)).getUTCDate()){
      info.date=[y,m.padStart(2,'0'),d.padStart(2,'0')].join('.');
      tail=tail.replace(fullDate[0],' '+y);
    }
  }
  tail=tail.trim();
  const date = tail.match(year);
  if (date) {
    info.year = Number(date[1]);
    const event = tail.slice(0, date.index).replace(/[\s,]+$/, '');
    if (event) info.event = event;
    else {
      // Rare year-first form, for example "2019 Mersin Açık".
      const venue = tail.slice(date.index! + date[0].length).match(/^\s+(\p{Lu}\p{L}+(?:\s+\p{Lu}\p{L}+){0,4}(?:\s+finali)?)/u);
      if (venue) info.event = venue[1];
    }
  } else if (/^\p{Lu}[\p{L}\p{M}]+$/u.test(tail) || (info.result && tail)) info.event = tail;
  return info;
}

// Block existing Markdown/HTML links, PGN tags, URLs and image captions without
// changing indices. A sentinel prevents an apparent pair across a removed tag.
const protectedText = /!?\[[^[\]\n]*\]\([^\n)]*\)|\[\w+\s+"[^\n]*?"\]|<a\b[^>]*>[\s\S]*?<\/a>|<[^>\n]+>|https?:\/\/\S+/gi;

export function detectMentions(text: string): Mention[] {
  const scan = text.replace(protectedText, s => '\0'.repeat(s.length));
  const found: Mention[] = [];
  for (const hit of scan.matchAll(pair)) {
    const index = hit.index!;
    let end = index + hit[0].length;
    let white = hit[1] || hit[5];
    let black = hit[3] || hit[6];
    let whiteGiven=hit[2]?.slice(1).trim(), blackGiven=hit[4]?.slice(1).trim();
    // In symmetric first-last notation retain the surnames. Do not shorten a
    // lone compound surname or remove a surname particle.
    if (!hit[1] && [white, black].every(name => /^\p{Lu}\p{L}+\s+\p{Lu}\p{L}+$/u.test(name))) {
      [whiteGiven,white]=white.split(/\s+/);
      [blackGiven,black]=black.split(/\s+/);
    }
    if (reject.test(white) || reject.test(black) || white === black) continue;
    if (!/\s[-‐‑‒–—−]\s/u.test(hit[0]) && (hit[0].match(/-/g)?.length ?? 0) > 1) continue;
    // Sometimes only the second name is comma-formatted. A following result
    // distinguishes "Li Chao2 - Flores, Di, 1-0" from an event name.
    if (!hit[1]) {
      const extra=scan.slice(end, end + 100).match(rightGiven)?.[0];
      if(extra){end+=extra.length;blackGiven=extra.slice(1).trim();}
    }
    const after = scan.slice(end, end + 120);
    const info = citationDetails(after);
    // A standalone label may be the entire <strong> node before an <em> date.
    // In running text require a citation cue, not just two capitalized words.
    if (!info.year && !info.result && !info.event && !hit[1] &&
        !(/(?:^|\n)[\s*_]*$/.test(scan.slice(Math.max(0, index - 16), index)) &&
          /^[\s*_.,]*(?:\n|$)/.test(after))) continue;
    found.push({label: text.slice(index, end), white, black, whiteGiven, blackGiven, index, end, ...info});
  }
  // "ile" states the opponents, never their colors. Only mark a dated game
  // reference so general comparisons or biographies cannot create a game.
  for (const hit of scan.matchAll(versus)) {
    const index = hit.index!;
    const end = index + hit[0].length;
    if (reject.test(hit[1]) || reject.test(hit[2])) continue;
    if (!hit[0].includes('Dr.') &&
        !/(?:oyna|oyun|parti|maç|karşılaş|mücadele)/i.test(scan.slice(end, end + 100))) continue;
    found.push({label: hit[0], white: hit[1], black: hit[2], unordered: true, year: Number(hit[3]), index, end});
  }
  return found.sort((a,b) => a.index - b.index);
}
