import { ValidationService } from './validation';

const ACCOUNT_ID = `G${'A'.repeat(55)}`;

describe('ValidationService.validateAccountFilter', () => {
  it('accepts a full account ID', () => {
    expect(ValidationService.validateAccountFilter({ accountId: ACCOUNT_ID })).toEqual({
      accountId: ACCOUNT_ID,
    });
  });

  it('accepts an account ID prefix for autocomplete', () => {
    expect(ValidationService.validateAccountFilter({ accountIdPrefix: 'GABC' })).toEqual({
      accountIdPrefix: 'GABC',
    });
  });

  it('rejects a prefix that does not use the base32 alphabet', () => {
    expect(() => ValidationService.validateAccountFilter({ accountIdPrefix: 'GABC1' })).toThrow(
      /Invalid account filter/
    );
  });

  it('rejects a prefix that does not start with G', () => {
    expect(() => ValidationService.validateAccountFilter({ accountIdPrefix: 'ABCD' })).toThrow(
      /Invalid account filter/
    );
  });

  it('rejects a prefix without any characters after G', () => {
    expect(() => ValidationService.validateAccountFilter({ accountIdPrefix: 'G' })).toThrow(
      /Invalid account filter/
    );
  });
});
