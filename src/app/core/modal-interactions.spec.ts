import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { CandidateProfileComponent } from '../pages/candidate-profile/candidate-profile.component';
import { TalentBankComponent } from '../pages/talent-bank/talent-bank.component';
import { DataApi } from './data-api';
import { Campaign, CandidateProfileData } from './models';

describe('Modal native interactions', () => {
  beforeEach(async () => {
    const api = jasmine.createSpyObj<DataApi>('DataApi', [
      'getCampaign', 'getCandidateProfile', 'getTalents', 'getTalentPoolCoverage',
    ]);
    const campaign: Campaign = {
      id: 'campaign-test', title: 'Campanha fictícia', description: 'Descrição fictícia',
      responsibilities: '', requirements: '', benefits: '', city: '', state: '',
      modality: 'remoto', contractType: 'clt', seniority: 'pleno', status: 'ativa',
      location: '', meta: '', totalCandidates: 1, currentPhaseLabel: 'Recebidos',
      currentPhaseKey: 'recebidos', funnelPercent: 0, phases: [], acceptsPublicApplications: false,
    };
    const profile: CandidateProfileData = {
      candidateId: 'candidate-test', name: 'Pessoa Fictícia', initials: 'PF', location: '',
      experienceLabel: '', phaseLabel: 'Recebidos', accent: 'terracota',
      contact: { email: 'candidate@example.test', phone: '', linkedin: '' },
      summary: '', experience: [], education: { degree: '', institution: '', period: '' },
      skills: [], ai: null, aiHistory: [],
    };
    api.getCampaign.and.returnValue(of(campaign));
    api.getCandidateProfile.and.returnValue(of(profile));
    api.getTalents.and.returnValue(of([]));
    api.getTalentPoolCoverage.and.returnValue(of([]));
    await TestBed.configureTestingModule({
      imports: [CandidateProfileComponent, TalentBankComponent],
      providers: [provideRouter([]), { provide: DataApi, useValue: api }],
    }).compileComponents();
  });

  function rejectionModal() {
    const fixture = TestBed.createComponent(CandidateProfileComponent);
    fixture.detectChanges();
    fixture.componentInstance.openRejectModal();
    fixture.detectChanges();
    return fixture;
  }

  it('allows a real radio click to choose the rejection reason and enable continuing', () => {
    const fixture = rejectionModal();
    const radio: HTMLInputElement = fixture.nativeElement.querySelector('.reason-card input');
    radio.click();
    fixture.detectChanges();
    expect(radio.checked).toBeTrue();
    expect(fixture.componentInstance.selectedReasonKey()).toBe(fixture.componentInstance.rejectionReasons[0].key);
    expect(fixture.nativeElement.querySelector('.reason-card').classList.contains('selected')).toBeTrue();
    const next: HTMLButtonElement = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.trim() === 'Continuar')!;
    expect(next.disabled).toBeFalse();
    expect(fixture.componentInstance.rejectModalOpen()).toBeTrue();
  });

  it('allows the rejection label to activate its radio without cancelling the native event', () => {
    const fixture = rejectionModal();
    const label: HTMLLabelElement = fixture.nativeElement.querySelector('.reason-card');
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    label.dispatchEvent(event);
    fixture.detectChanges();
    expect(event.defaultPrevented).toBeFalse();
    expect(label.querySelector('input')!.checked).toBeTrue();
    expect(fixture.componentInstance.rejectModalOpen()).toBeTrue();
  });

  it('still closes the rejection modal when the backdrop itself is clicked', () => {
    const fixture = rejectionModal();
    fixture.nativeElement.querySelector('.modal-backdrop').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.rejectModalOpen()).toBeFalse();
    expect(fixture.nativeElement.querySelector('.modal-backdrop')).toBeNull();
  });

  it('preserves native clicks inside the manual talent form and closes on the backdrop', () => {
    const fixture = TestBed.createComponent(TalentBankComponent);
    fixture.detectChanges();
    fixture.componentInstance.openManualForm();
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#mt-name');
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    input.dispatchEvent(event);
    expect(event.defaultPrevented).toBeFalse();
    expect(fixture.componentInstance.showManualForm()).toBeTrue();
    fixture.nativeElement.querySelector('.modal-backdrop').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.showManualForm()).toBeFalse();
  });
});
