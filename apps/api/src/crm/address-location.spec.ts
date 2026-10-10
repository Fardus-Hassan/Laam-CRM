import {
  listDistrictOptions,
  listPathaoZoneOptions,
  matchAddressLocation,
  needlesForDistrict,
  needlesForZone,
} from './address-location';

describe('address location', () => {
  it('reads Chittagong and Chandgaon from a misspelled address', () => {
    expect(matchAddressLocation('Chittgong kalur ghat industrial area.')).toEqual({
      district: 'Chittagong',
      city: 'Chittagong',
      zone: 'Chandgaon',
      area: 'Kalurghat',
    });
  });

  it('reads Kushtia and Kumarkhali from Bangla text', () => {
    expect(matchAddressLocation('আমু খেতি ও সন খোলা - কুমারখালী , কুষ্টিয়া ।')).toEqual({
      district: 'Kushtia',
      city: 'Kushtia',
      zone: 'Kumarkhali',
      area: null,
    });
  });

  it('leaves a address with no place name unmatched', () => {
    expect(matchAddressLocation('internal office testing')).toBeNull();
  });

  it('reads Patuakhali from a Bangla address that was saved as Unknown', () => {
    expect(
      matchAddressLocation('বাসা পুরানবাগ দশমিনা থানা পটুয়াখালী জেলা।'),
    ).toMatchObject({ district: 'Patuakhali', zone: null });
    const yya = `বাসা পুরানবাগ দশমিনা থানা পটু\u09DFাখালী জেলা।`;
    expect(matchAddressLocation(yya)?.district).toBe('Patuakhali');
  });

  it('keeps a district when no locality is named', () => {
    expect(matchAddressLocation('house 2, dhaka')).toMatchObject({
      district: 'Dhaka',
      zone: null,
    });
  });

  it('uses the 64 Bangladesh districts, not names typed in settings', () => {
    const names = listDistrictOptions().map((option) => option.value);
    expect(names).toHaveLength(64);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(new Set(names).size).toBe(64);
    expect(names).toEqual(expect.arrayContaining(['Chittagong', 'Kushtia', "Cox's Bazar"]));
    expect(listPathaoZoneOptions().map((option) => option.value)).toEqual(
      expect.arrayContaining(['Chandgaon', 'Kumarkhali']),
    );
  });

  it('includes Bangla spellings in the district filter needles', () => {
    expect(needlesForDistrict('Kushtia')).toEqual(expect.arrayContaining(['কুষ্টিয়া', 'কুমারখালী']));
    expect(needlesForZone('Kumarkhali')).toContain('কুমারখালী');
    expect(needlesForZone('Kumarkhali')).not.toContain('Kushtia');
  });
});
