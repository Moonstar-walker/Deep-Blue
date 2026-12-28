"""Surge XT synth patches, created programmatically from the plugin's exposed parameters."""
from copy import deepcopy

SILENT = {'a_osc_3_type': 'Classic', 'a_osc_3_shape': {'mode': 'num', 'value': 0.0},
          'a_osc_3_mute': 'True', 'a_osc_3_unison_voices': '1 voice', 'a_osc_3_octave': {'mode': 'num', 'value': 0.0},
          'a_osc_3_volume': {'mode': 'num', 'value': -48.0}}


def _voices(n):
    return '1 voice' if int(n) == 1 else '%d voices' % int(n)


def _osc(i, type_='Classic', shape=0.0, mute='False', octave=0, vol_db=0.0, uni=1, detune=10.0, pitch=0.0):
    p = 'a_osc_%d_' % i
    return {
        p + 'type': type_, p + 'shape': {'mode': 'num', 'value': float(shape)}, p + 'mute': mute,
        p + 'octave': {'mode': 'num', 'value': float(octave)}, p + 'volume': {'mode': 'num', 'value': float(vol_db)},
        p + 'unison_voices': _voices(uni), p + 'unison_detune': {'mode': 'cents', 'value': float(detune)},
        p + 'pitch': {'mode': 'semis', 'value': float(pitch)},
    }


def _base(**over):
    patch = {
        'a_play_mode': 'Poly', 'a_width': {'mode': 'num', 'value': 100.0},
        'a_volume': {'mode': 'num', 'value': -3.0},
        'a_filter_2_type': 'Off',
        'a_filter_1_type': 'LP 24 dB', 'a_filter_1_cutoff': {'mode': 'num', 'value': 4000.0},
        'a_filter_1_resonance': {'mode': 'num', 'value': 10.0},
        'a_filter_1_feg_mod_amount': {'mode': 'semis', 'value': 0.0},
        'a_filter_eg_attack': {'mode': 'ms', 'value': 0.0}, 'a_filter_eg_decay': {'mode': 'ms', 'value': 300.0},
        'a_filter_eg_sustain': {'mode': 'num', 'value': 100.0}, 'a_filter_eg_release': {'mode': 'ms', 'value': 150.0},
        'a_amp_eg_attack': {'mode': 'ms', 'value': 2.0}, 'a_amp_eg_decay': {'mode': 'ms', 'value': 250.0},
        'a_amp_eg_sustain': {'mode': 'num', 'value': 80.0}, 'a_amp_eg_release': {'mode': 'ms', 'value': 150.0},
    }
    patch.update(_osc(1))
    patch.update(_osc(2, mute='True'))
    patch.update(deepcopy(SILENT))
    patch.update(over)
    return patch


def bass():
    p = _base(**{
        'a_filter_1_type': 'LP 24 dB', 'a_filter_1_cutoff': {'mode': 'num', 'value': 560.0},
        'a_filter_1_resonance': {'mode': 'num', 'value': 24.0},
        'a_filter_1_feg_mod_amount': {'mode': 'semis', 'value': 20.0},
        'a_filter_eg_attack': {'mode': 'ms', 'value': 0.0}, 'a_filter_eg_decay': {'mode': 'ms', 'value': 240.0},
        'a_filter_eg_sustain': {'mode': 'num', 'value': 25.0}, 'a_filter_eg_release': {'mode': 'ms', 'value': 140.0},
        'a_amp_eg_attack': {'mode': 'ms', 'value': 0.0}, 'a_amp_eg_decay': {'mode': 'ms', 'value': 170.0},
        'a_amp_eg_sustain': {'mode': 'num', 'value': 64.0}, 'a_amp_eg_release': {'mode': 'ms', 'value': 85.0},
        'a_volume': {'mode': 'num', 'value': -1.5},
    })
    p.update(_osc(1, 'Classic', shape=0.0, uni=1, detune=0.0))
    p.update(_osc(2, 'Classic', shape=0.0, octave=-1, vol_db=-9.0, uni=1, detune=0.0))
    return p


def lead_supersaw():
    p = _base(**{
        'a_filter_1_type': 'LP 24 dB', 'a_filter_1_cutoff': {'mode': 'num', 'value': 5000.0},
        'a_filter_1_resonance': {'mode': 'num', 'value': 14.0},
        'a_amp_eg_attack': {'mode': 'ms', 'value': 6.0}, 'a_amp_eg_decay': {'mode': 'ms', 'value': 380.0},
        'a_amp_eg_sustain': {'mode': 'num', 'value': 88.0}, 'a_amp_eg_release': {'mode': 'ms', 'value': 170.0},
        'a_volume': {'mode': 'num', 'value': -3.0},
    })
    p.update(_osc(1, 'Classic', shape=0.0, uni=7, detune=22.0))
    p.update(_osc(2, 'Classic', shape=100.0, octave=1, vol_db=-11.0, uni=5, detune=14.0))
    return p


def lead_bright():
    p = _base(**{
        'a_filter_1_type': 'LP 24 dB', 'a_filter_1_cutoff': {'mode': 'num', 'value': 6400.0},
        'a_filter_1_resonance': {'mode': 'num', 'value': 10.0},
        'a_amp_eg_attack': {'mode': 'ms', 'value': 4.0}, 'a_amp_eg_decay': {'mode': 'ms', 'value': 300.0},
        'a_amp_eg_sustain': {'mode': 'num', 'value': 90.0}, 'a_amp_eg_release': {'mode': 'ms', 'value': 140.0},
        'a_volume': {'mode': 'num', 'value': -4.5},
    })
    p.update(_osc(1, 'Classic', shape=100.0, uni=3, detune=10.0))
    p.update(_osc(2, 'Classic', shape=0.0, vol_db=-7.0, uni=7, detune=18.0))
    return p


def pluck(cutoff=2600.0, res=26.0, feg=24.0, fdec=180.0, adec=240.0, sust=0.0, rel=150.0, vol=-2.0,
          uni=5, detune=14.0, shape=0.0):
    p = _base(**{
        'a_filter_1_type': 'LP 24 dB', 'a_filter_1_cutoff': {'mode': 'num', 'value': float(cutoff)},
        'a_filter_1_resonance': {'mode': 'num', 'value': float(res)},
        'a_filter_1_feg_mod_amount': {'mode': 'semis', 'value': float(feg)},
        'a_filter_eg_attack': {'mode': 'ms', 'value': 0.0}, 'a_filter_eg_decay': {'mode': 'ms', 'value': float(fdec)},
        'a_filter_eg_sustain': {'mode': 'num', 'value': 12.0}, 'a_filter_eg_release': {'mode': 'ms', 'value': float(rel * 0.8)},
        'a_amp_eg_attack': {'mode': 'ms', 'value': 0.0}, 'a_amp_eg_decay': {'mode': 'ms', 'value': float(adec)},
        'a_amp_eg_sustain': {'mode': 'num', 'value': float(sust)}, 'a_amp_eg_release': {'mode': 'ms', 'value': float(rel)},
        'a_volume': {'mode': 'num', 'value': float(vol)},
    })
    p.update(_osc(1, 'Classic', shape=shape, uni=uni, detune=detune))
    p.update(_osc(2, 'Classic', shape=100.0, octave=1, vol_db=-13.0, uni=max(1, uni - 2), detune=8.0))
    return p


def all_patches():
    return {
        'bass': bass(),
        'lead_supersaw': lead_supersaw(),
        'lead_bright': lead_bright(),
        'arp_soft': pluck(cutoff=2200.0, res=22.0, feg=22.0, fdec=200.0, adec=300.0, rel=200.0, vol=-2.5, uni=5, detune=13.0),
        'arp_bright': pluck(cutoff=3600.0, res=26.0, feg=26.0, fdec=160.0, adec=190.0, rel=140.0, vol=-2.5, uni=5, detune=16.0),
    }