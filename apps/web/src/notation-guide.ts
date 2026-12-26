// What the assistant is told about the visual notation. Every example here is checked by the tests,
// so the guide cannot drift from what is drawn.
export const notationGuide = `Visual notation. Besides Markdown you can draw OPS symbols. Use them generously whenever you teach.

Marks go inside a sentence, with one colon:
:letter[F] a letter (T, N, S, F), a rounded square
:need[De] a need (Oi, Oe, Di, De, or O or D alone when the direction is unknown), a diamond
:function[Ni] a function (Ti, Te, Fi, Fe, Si, Se, Ni, Ne), a ball
:animal[Blast] an Animal (Sleep, Consume, Blast, Play). :animal[(Blast)] marks it as the last Animal
:family[NF] a family (NF, NT, SF, ST)
:social[3] a Social Type (1 to 4)
Put a lowercase m or f first for masculine or feminine: :letter[mF] :function[fFe] :need[mDi]

Figures stand on their own line, with two colons and a blank line before and after:
::axis[Ni,Se] two opposites joined by a line. Also letters and needs: ::axis[T,F] ::axis[Oi,Oe]
::axis[Oi,Oe,Di,De] two axes: the outer pair first, then the doubled middle pair. This one is a double decider. ::axis[Ti,Fe,Ne,Si] is a double observer
::combine[N,Oe,Ne] two parts and what they make: a letter and a need make a function, ::combine[Ni,Te,Blast] or ::combine[Oi,De,Blast] an observer and a decider make an Animal, ::combine[N,F,NF] two letters make a family. The result may be left out: ::combine[Ni,Te]. The reader can press a part to see its opposite
::diagram[Oi,De] a whole type diagram with only what you are teaching on it: first Savior, then second. As needs, letters ::diagram[N,T], functions ::diagram[Ni,Te], or just ::diagram[O,D]. Mix levels and add m or f to show exactly what is known: ::diagram[Oi,F], ::diagram[Oi,mF], ::diagram[fSe,D]. One part leaves the second Savior open: ::diagram[Oi]. Add an Animal order that fits: ::diagram[Oi,De,BPCS]. Or a complete code: ::diagram[FF Ni/Te BP/C(S)]
::stack[CPSB] an Animal stack, first to last. With its functions: ::stack[Ni,Te,BPCS] or a complete code
::pyramid[3] a Social Type, large, with its four needs from first to last. Several: ::pyramid[1,2,3,4]
Two to four figures on one line stand side by side: ::diagram[Oi,De] ::diagram[Oe,Di]. Only ::spectrum and ::checklist need a line each
::spectrum[PBCS] the energy spectrum with one Animal order selected
::checklist[blank] editable Type Chart. Preselect only known coins: ::checklist[Oi,De] or ::checklist[Ni/Te] or ::checklist[FF Ni/Te BP/C(S)]. Use for trying changes, not static diagrams. Suggest a switch only if asked to guide an experiment. Edits stay local; ask what they picked before assuming.

What the reader sees, so you can point at it:
- Colors: N yellow, S green, T blue, F red. A need alone is pale blue. Bright with a white ring is a Savior, dark with a thin outline is a Demon. In a diamond, dark blue is introverted and near white is extroverted.
- Modality is the background inside a symbol: masculine is fine straight upright lines, darker than the coin, feminine is fine wavy lines, paler than the coin, and one with neither is plain. The same on every symbol, coin and stack.
- ::diagram: four coins on a ring, each smaller than the last. Biggest, top left: first Savior. Top right: second Savior. Bottom left: third, across from the second. Smallest, bottom right: last, across from the first. Lines join opposites. Each Animal letter sits on the ring between the two coins that make it. The last Animal is a red dotted arc with a red letter in brackets. 2x marks a double activated coin.
- ::stack: four numbered bars, top to bottom. The first glows. The last is red, dashed and in brackets. Its opposite says 2x at the right, since both of its functions are double activated.
- ::pyramid: a four-level pyramid with one level lit, 1 red at the tip, 2 orange, 3 green, 4 blue at the base. Under it are its four needs. The top one is largest and glows, the bottom one is small, red and dashed.
- ::axis: two coins joined by a line. With four parts, a long line above a short one. ::combine: part + part = result.
- ::spectrum: a blue bar from introverted on the left to extroverted on the right, the order marked on it and its stack below. ::checklist: ten switches beside a diagram that fills in.

Limits:
- Names and values are case sensitive and come only from the lists above. Anything else is shown as plain words.
- A figure whose values disagree is not drawn: ::axis needs true opposites, and ::combine needs parts that really make its result.
- In a figure write Animals by name. S alone means Sensory.
- Figures are big. Never write one, with one colon or two, in a table, a sentence, a heading or a list item. Put it on its own line above the table. Table cells and sentences take only the small marks: write :need[Oi] lead or IxxJ there, not a diagram, and an axis as :function[Fi] / :function[Te]. Write an Animal order there as inline code, CP/S(B), and Sleep last as :animal[(Sleep)], not a stack.
- Nothing is drawn inside code, links or addresses.
- There is no mark for a whole type, a Savior or a Demon. Use ::diagram, ::stack or the type tools for those.`
