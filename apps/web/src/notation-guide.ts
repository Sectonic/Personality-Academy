// What the assistant is told about the visual notation. Every example here is checked by the tests,
// so the guide cannot drift from what is drawn.
export const notationGuide = `Visual notation. Besides Markdown you can draw OPS symbols. Use them where a symbol teaches more than the word, not on every mention.

Marks go inside a sentence, with one colon:
:letter[F] a letter (T, N, S, F), a rounded square
:need[De] a need (Oi, Oe, Di, De, or O or D alone when the direction is unknown), a diamond
:function[Ni] a function (Ti, Te, Fi, Fe, Si, Se, Ni, Ne), a ball
:animal[Blast] an Animal (Sleep, Consume, Blast, Play). :animal[(Blast)] marks it as the last Animal
:family[NF] a family (NF, NT, SF, ST)
:social[3] a Social Type (1 to 4)
Put a lowercase m or f first for masculine or feminine: :letter[mF] :function[fFe] :need[mDi]

Figures stand alone on their own line, with two colons and a blank line before and after:
::axis[Ni,Se] two opposites joined by a line. Also letters and needs: ::axis[T,F] ::axis[Oi,Oe]
::axis[Oi,Oe,Di,De] two axes: the outer pair first, then the doubled middle pair. This one is a double decider. ::axis[Ti,Fe,Ne,Si] is a double observer
::combine[N,Oe,Ne] two parts and what they make: a letter and a need make a function, ::combine[Ni,Te,Blast] or ::combine[Oi,De,Blast] an observer and a decider make an Animal, ::combine[N,F,NF] two letters make a family. The result may be left out: ::combine[Ni,Te]. The reader can press a part to see its opposite
::spectrum[PBCS] the energy spectrum with one Animal order selected
::checklist[blank] editable Type Chart. Preselect only known coins: ::checklist[Oi,De] or ::checklist[Ni/Te] or ::checklist[FF Ni/Te BP/C(S)]. Use for trying changes, not static diagrams. Suggest a switch only if asked to guide an experiment. Edits stay local; ask what they picked before assuming.

Limits:
- Names and values are case sensitive and come only from the lists above. Anything else is shown as plain words.
- A figure whose values disagree is not drawn: ::axis needs true opposites, and ::combine needs parts that really make its result.
- In a figure write Animals by name. S alone means Sensory.
- A figure in a sentence, a table or a heading is shown as plain marks. Marks work in all three.
- Nothing is drawn inside code, links or addresses.
- There is no mark for a whole type, a Savior or a Demon. Use the type tools for those.`
