import { TestBed } from '@angular/core/testing';
import { Store, provideStore } from '@ngrx/store';
import { TranslateLoader, TranslateService, provideTranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';
import { setLanguage } from '../../store/ui/ui.actions';
import { uiFeatureKey, uiReducer } from '../../store/ui/ui.reducer';
import { selectLanguage } from '../../store/ui/ui.selectors';
import { LanguageService } from './language.service';

describe('LanguageService', () => {
  let answers: Record<string, Subject<{ HELLO: string }>>;
  let service: LanguageService;

  const answer = (language: string, text: string) => {
    answers[language].next({ HELLO: text });
    answers[language].complete();
  };
  const shown = () => ({
    language: TestBed.inject(Store).selectSignal(selectLanguage)(),
    text: TestBed.inject(TranslateService).instant('HELLO'),
    remembered: localStorage.getItem('cm-language'),
    failed: service.failed(),
  });

  function setUp(language: string): void {
    localStorage.clear();
    answers = {};
    TestBed.configureTestingModule({
      providers: [
        provideStore({ [uiFeatureKey]: uiReducer }),
        provideTranslateService(),
        { provide: TranslateLoader, useValue: { getTranslation: (asked: string) => (answers[asked] = new Subject()) } },
      ],
    });
    TestBed.inject(Store).dispatch(setLanguage({ language }));
    service = TestBed.inject(LanguageService);
  }

  it('remembers a language once its texts are there', () => {
    setUp('fr');
    service.start().subscribe();
    answer('fr', 'Bonjour');
    service.choose('en');
    expect(shown()).toEqual({ language: 'fr', text: 'Bonjour', remembered: null, failed: null });
    expect(service.loading()).toBe(true);
    answer('en', 'Hello');
    expect(shown()).toEqual({ language: 'en', text: 'Hello', remembered: 'en', failed: null });
  });

  it('stops waiting on any outcome', () => {
    setUp('fr');
    service.start().subscribe();
    answer('fr', 'Bonjour');
    service.choose('en');
    answers['en'].error('gone');
    expect(service.loading()).toBe(false);
    service.choose('en');
    service.choose('fr');
    expect(service.loading()).toBe(false);
  });

  it('stays in the previous language after a failure, and loads the texts the next time', () => {
    setUp('fr');
    service.start().subscribe();
    answer('fr', 'Bonjour');
    service.choose('en');
    answers['en'].error('gone');
    expect(shown()).toEqual({ language: 'fr', text: 'Bonjour', remembered: null, failed: 'en' });
    service.choose('fr');
    expect(shown().failed).toBeNull();
    service.choose('en');
    answer('en', 'Hello');
    expect(shown()).toEqual({ language: 'en', text: 'Hello', remembered: 'en', failed: null });
  });

  it('follows the last choice, whatever the order of the answers', () => {
    setUp('fr');
    service.start().subscribe();
    answer('fr', 'Bonjour');
    service.choose('en');
    service.choose('fr');
    answer('en', 'Hello');
    expect(shown()).toEqual({ language: 'fr', text: 'Bonjour', remembered: 'fr', failed: null });
  });

  it('starts in French when the language of the visitor is missing, without forgetting it', () => {
    setUp('en');
    localStorage.setItem('cm-language', 'en');
    service.start().subscribe();
    answers['en'].error('gone');
    answer('fr', 'Bonjour');
    expect(shown()).toEqual({ language: 'fr', text: 'Bonjour', remembered: 'en', failed: 'en' });
  });

  it('does not start without any texts', () => {
    setUp('fr');
    const error = vi.fn();
    service.start().subscribe({ error });
    answers['fr'].error('gone');
    expect(error).toHaveBeenCalledWith('gone');
  });
});
