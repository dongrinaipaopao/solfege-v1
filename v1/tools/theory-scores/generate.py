#!/usr/bin/env python3
"""Generate the theory level score snippets with MuseScore.

Usage: python3 generate.py
Requires MuseScore 4 at /Applications/MuseScore 4.app (override with MSCORE).
Outputs MusicXML + raw SVG next to this script; run crop_svg.py afterwards.
"""
import os
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

HERE = os.path.dirname(os.path.abspath(__file__))
MSCORE = os.environ.get('MSCORE', '/Applications/MuseScore 4.app/Contents/MacOS/mscore')


def note(step, octave, dur=4, typ='whole', alter=0, chord=False, markings=''):
    accidental = f'<alter>{alter}</alter>' if alter else ''
    chord_tag = '<chord/>' if chord else ''
    return (
        f'<note>{chord_tag}<pitch><step>{step}</step>{accidental}'
        f'<octave>{octave}</octave></pitch><duration>{dur}</duration><type>{typ}</type>{markings}</note>'
    )


def score(notes_xml, fifths=0, divisions=1, time=None, second=None, page_width=None):
    key = f'<key><fifths>{fifths}</fifths></key>' if fifths else ''
    meter = time_signature(*time) if time else ''
    layout = (f'''<defaults><scaling><millimeters>7</millimeters><tenths>40</tenths></scaling>
      <page-layout><page-height>1150</page-height><page-width>{page_width}</page-width>
      <page-margins type="both"><left-margin>18</left-margin><right-margin>18</right-margin>
      <top-margin>40</top-margin><bottom-margin>40</bottom-margin></page-margins>
    </page-layout></defaults>''' if page_width else '')
    extra = f'<measure number="2">{second}</measure>' if second else ''
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
  {layout}<part-list><score-part id="P1"><part-name>Music</part-name></score-part></part-list>
  <part id="P1"><measure number="1">
    <attributes><divisions>{divisions}</divisions>{key}{meter}<clef><sign>G</sign><line>2</line></clef></attributes>
    {notes_xml}
  </measure>{extra}</part>
</score-partwise>'''


def melodic(pitches, dur=2, typ='half'):
    return ''.join(note(step, octave, dur, typ) for step, octave in pitches)


def chord(pitches, dur=4, typ='whole'):
    head = note(*pitches[0], dur, typ)
    tail = ''.join(note(step, octave, dur, typ, chord=True) for step, octave in pitches[1:])
    return head + tail


def eighths(pitches):
    return ''.join(note(step, octave, 1, 'eighth') for step, octave in pitches)


def time_signature(beats, unit):
    return f'<time><beats>{beats}</beats><beat-type>{unit}</beat-type></time>'


def beamed_group(pitches):
    notes = []
    for i, (step, octave) in enumerate(pitches):
        beam = 'begin' if i == 0 else 'end' if i == len(pitches) - 1 else 'continue'
        markings = f'<beam number="1">{beam}</beam>'
        if i == 0:
            markings += '<notations><articulations><accent/></articulations></notations>'
        notes.append(note(step, octave, 1, 'eighth', markings=markings))
    return ''.join(notes)


SPECS = {
    'interval-third': score(melodic([('C', 5), ('E', 5)])),
    'interval-sixth': score(melodic([('E', 5), ('C', 6)])),
    'chord-major': score(chord([('C', 5), ('E', 5), ('G', 5)])),
    'chord-minor': score(chord([('A', 4), ('C', 5), ('E', 5)])),
    'scale-major': score(
        eighths([('C', 5), ('D', 5), ('E', 5), ('F', 5), ('G', 5), ('A', 5), ('B', 5), ('C', 6)]),
        divisions=2,
    ),
    'scale-minor': score(
        eighths([('A', 4), ('B', 4), ('C', 5), ('D', 5), ('E', 5), ('F', 5), ('G', 5), ('A', 5)]),
        divisions=2,
    ),
    'dotted-value': score(
        note('G', 4, 3, 'half', markings='<dot/>') + note('A', 4, 1, 'quarter'),
        time=(4, 4),
    ),
    'meter-groups': score(
        beamed_group([('C', 5), ('D', 5), ('E', 5)]) + beamed_group([('F', 5), ('E', 5), ('D', 5)]),
        divisions=2, time=(6, 8), page_width=660,
        second='<attributes>' + time_signature(3, 4) + '</attributes>' +
            beamed_group([('C', 5), ('D', 5)]) + beamed_group([('E', 5), ('F', 5)]) +
            beamed_group([('E', 5), ('D', 5)]),
    ),
    'interval-inversion': score(chord([('C', 4), ('E', 4)]), second=chord([('E', 4), ('C', 5)])),
    'dominant-seventh': score(chord([('G', 4), ('B', 4), ('D', 5), ('F', 5)]),
                              second=chord([('B', 4), ('D', 5), ('F', 5), ('G', 5)])),
    'key-signatures': score(note('A', 4), fifths=3, page_width=420,
                            second='<attributes><key><fifths>-2</fifths></key></attributes>' +
                                note('B', 4, alter=-1)),
    'pentatonic-gong': score(
        eighths([('C', 5), ('D', 5), ('E', 5), ('G', 5)]) +
        note('A', 5, 2, 'quarter') + note('C', 6, 2, 'quarter'), divisions=2,
    ),
}


def main():
    for name, xml in SPECS.items():
        source = os.path.join(HERE, f'{name}.musicxml')
        with open(source, 'w', encoding='utf-8') as handle:
            handle.write(xml)
        with TemporaryDirectory() as folder:
            target = Path(folder, f'{name}.svg')
            subprocess.run([MSCORE, '-o', str(target), source], check=True)
            pages = list(target.parent.glob(f'{name}-*.svg'))
            if len(pages) != 1:
                raise RuntimeError(f'{name}: expected a single page, got {len(pages)}')
            Path(HERE, f'{name}-1.svg').write_bytes(pages[0].read_bytes())
        print('built', name)


if __name__ == '__main__':
    main()
