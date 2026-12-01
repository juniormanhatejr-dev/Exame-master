import React, { useState, useMemo } from 'react';
import {
  Calendar,
  Clock,
  Check,
  Plus,
  X,
  AlertTriangle,
  Trash2,
  TrendingUp
} from 'lucide-react';
import { StudyPlan, StudyTask, ExamAttemptRecord } from '../types';
import { INITIAL_STUDY_PLAN } from '../data/mockData';

interface StudyPlanPanelProps {
  targetCourse: string;
  targetUniversity: string;
  studyPlan?: StudyPlan;
  onSavePlan?: (updated: StudyPlan) => void;
  onClose?: () => void;
  embedded?: boolean;
  attempts?: ExamAttemptRecord[];
}

export const StudyPlanPanel: React.FC<StudyPlanPanelProps> = ({
  targetCourse,
  targetUniversity,
  studyPlan: controlledPlan,
  onSavePlan,
  onClose,
  embedded = false,
  attempts = []
}) => {
  const [internalPlan, setInternalPlan] = useState<StudyPlan>(() => {
    try {
      const saved = localStorage.getItem('em_user_study_plan');
      return saved ? JSON.parse(saved) : INITIAL_STUDY_PLAN;
    } catch {
      return INITIAL_STUDY_PLAN;
    }
  });

  const studyPlan = controlledPlan ?? internalPlan;

  const [newTaskDay, setNewTaskDay] = useState('Segunda-feira');
  const [newTaskSubject, setNewTaskSubject] = useState('Matemática');
  const [newTaskTopic, setNewTaskTopic] = useState('');
  const [newTaskDuration, setNewTaskDuration] = useState(60);
  const [newTaskPriority] = useState<'Alta' | 'Média' | 'Normal'>('Alta');
  const [showAddForm, setShowAddForm] = useState(false);

  const savePlan = (updated: StudyPlan) => {
    if (onSavePlan) {
      onSavePlan(updated);
    } else {
      setInternalPlan(updated);
      try {
        localStorage.setItem('em_user_study_plan', JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
    }
  };

  const toggleTask = (taskId: string) => {
    const updatedTasks = studyPlan.tasks.map(t =>
      t.id === taskId ? { ...t, completed: !t.completed } : t
    );
    savePlan({ ...studyPlan, tasks: updatedTasks });
  };

  const deleteTask = (taskId: string) => {
    const updatedTasks = studyPlan.tasks.filter(t => t.id !== taskId);
    savePlan({ ...studyPlan, tasks: updatedTasks });
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTopic.trim()) return;

    const newTask: StudyTask = {
      id: `tsk-${Date.now()}`,
      day: newTaskDay,
      subject: newTaskSubject,
      topic: newTaskTopic.trim(),
      durationMinutes: Number(newTaskDuration) || 60,
      completed: false,
      priority: newTaskPriority
    };

    savePlan({
      ...studyPlan,
      tasks: [...studyPlan.tasks, newTask]
    });

    setNewTaskTopic('');
    setShowAddForm(false);
  };

  const completedCount = studyPlan.tasks.filter(t => t.completed).length;
  const progressPct = studyPlan.tasks.length > 0
    ? Math.round((completedCount / studyPlan.tasks.length) * 100)
    : 0;

  const realSubjectDiagnostic = useMemo(() => {
    if (!attempts || attempts.length === 0) return null;
    const bySubject: Record<string, { sum: number; count: number }> = {};
    attempts.forEach(att => {
      if (!bySubject[att.subject]) {
        bySubject[att.subject] = { sum: 0, count: 0 };
      }
      bySubject[att.subject].sum += att.score;
      bySubject[att.subject].count += 1;
    });
    const entries = Object.entries(bySubject).map(([subject, stat]) => ({
      subject,
      avg: Number((stat.sum / stat.count).toFixed(1)),
      count: stat.count,
    }));
    const strong = entries.filter(e => e.avg >= 14);
    const attention = entries.filter(e => e.avg < 14);
    return { strong, attention };
  }, [attempts]);

  return (
    <div
      className={
        embedded
          ? 'bg-white rounded-2xl border border-stone-200 shadow-2xs overflow-hidden flex flex-col'
          : 'bg-white rounded-2xl max-w-2xl w-full border border-stone-200 shadow-2xl my-auto overflow-hidden flex flex-col max-h-[90vh]'
      }
    >
      {/* Header */}
      <div className="bg-emerald-850 text-white p-5 sm:p-6 relative shrink-0">
        {!embedded && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar plano de estudos"
            className="absolute top-4 right-4 text-emerald-200 hover:text-white p-1.5 rounded-lg hover:bg-emerald-900 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        <div className="flex items-center space-x-2 text-xs text-amber-300 font-bold uppercase tracking-wider mb-1">
          <Calendar className="w-4 h-4" />
          <span>Plano de Estudos Personalizado</span>
        </div>

        <h3 className="text-xl sm:text-2xl font-serif font-bold text-white">
          Cronograma & Metas Semanais
        </h3>
        <p className="text-xs text-emerald-100 mt-1">
          Preparação direcionada para <strong>{targetCourse}</strong> ({targetUniversity}).
        </p>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-3 bg-stone-50 border-b border-stone-200 text-center shrink-0">
        <div className="p-3 sm:p-4 border-r border-stone-200">
          <div className="text-[11px] text-stone-500 uppercase tracking-wider font-semibold">Tempo Restante</div>
          <div className="text-lg sm:text-xl font-bold font-mono text-emerald-900 mt-0.5">
            {studyPlan.daysRemaining}d
          </div>
          <div className="text-[10px] text-stone-500">até às provas</div>
        </div>

        <div className="p-3 sm:p-4 border-r border-stone-200">
          <div className="text-[11px] text-stone-500 uppercase tracking-wider font-semibold">Meta Semanal</div>
          <div className="text-lg sm:text-xl font-bold font-mono text-stone-900 mt-0.5">
            {studyPlan.weeklyTargetHours}h
          </div>
          <div className="text-[10px] text-stone-500">dedicação semanal</div>
        </div>

        <div className="p-3 sm:p-4">
          <div className="text-[11px] text-stone-500 uppercase tracking-wider font-semibold">Cumprimento</div>
          <div className="text-lg sm:text-xl font-bold font-mono text-emerald-700 mt-0.5">
            {progressPct}%
          </div>
          <div className="text-[10px] text-stone-500">
            {completedCount}/{studyPlan.tasks.length} metas
          </div>
        </div>
      </div>

      {/* Body */}
      <div className={embedded ? 'p-5 sm:p-6 space-y-5' : 'flex-1 overflow-y-auto p-5 sm:p-6 space-y-5'}>
        {realSubjectDiagnostic && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
              <span className="font-bold text-emerald-950 flex items-center space-x-1">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
                <span>Pontos Fortes:</span>
              </span>
              <p className="text-emerald-900 font-medium">
                {realSubjectDiagnostic.strong.length > 0
                  ? realSubjectDiagnostic.strong.map(s => `${s.subject} (${s.avg}/20)`).join(', ')
                  : 'Sem disciplinas acima de 14 val. ainda.'}
              </p>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-1">
              <span className="font-bold text-amber-950 flex items-center space-x-1">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                <span>Disciplinas para Reforço:</span>
              </span>
              <p className="text-amber-900 font-medium">
                {realSubjectDiagnostic.attention.length > 0
                  ? realSubjectDiagnostic.attention.map(s => `${s.subject} (${s.avg}/20)`).join(', ')
                  : 'Todas as disciplinas praticadas estão na meta.'}
              </p>
            </div>
          </div>
        )}

        {/* Tasks List */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-serif font-bold text-sm sm:text-base text-stone-900">
              Roteiro Semanal ({studyPlan.tasks.length})
            </h4>
            <button
              type="button"
              onClick={() => setShowAddForm(prev => !prev)}
              className="px-3 py-1.5 rounded-lg border border-stone-300 hover:border-emerald-700 text-xs font-semibold text-stone-700 hover:text-emerald-900 flex items-center space-x-1 cursor-pointer transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddForm ? 'Fechar' : 'Adicionar Meta'}</span>
            </button>
          </div>

          {showAddForm && (
            <form onSubmit={handleAddTask} className="p-4 bg-stone-50 border border-stone-200 rounded-xl space-y-3 animate-fade-in">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1 text-xs">
                  <label className="font-bold text-stone-700 block">Dia da Semana</label>
                  <select
                    value={newTaskDay}
                    onChange={(e) => setNewTaskDay(e.target.value)}
                    className="w-full p-2 border border-stone-300 rounded-lg bg-white text-stone-900"
                  >
                    {['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'].map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 text-xs">
                  <label className="font-bold text-stone-700 block">Disciplina</label>
                  <select
                    value={newTaskSubject}
                    onChange={(e) => setNewTaskSubject(e.target.value)}
                    className="w-full p-2 border border-stone-300 rounded-lg bg-white text-stone-900"
                  >
                    {['Matemática', 'Física', 'Português', 'Química', 'Biologia', 'História', 'Geografia', 'Simulado'].map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 text-xs">
                  <label className="font-bold text-stone-700 block">Duração (min)</label>
                  <input
                    type="number"
                    min="15"
                    max="240"
                    value={newTaskDuration}
                    onChange={(e) => setNewTaskDuration(Number(e.target.value))}
                    className="w-full p-2 border border-stone-300 rounded-lg bg-white text-stone-900 font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1 text-xs">
                <label className="font-bold text-stone-700 block">Assunto / Atividade *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Resolver 10 exercícios de Trigonometria da UEM 2024"
                  value={newTaskTopic}
                  onChange={(e) => setNewTaskTopic(e.target.value)}
                  className="w-full p-2 border border-stone-300 rounded-lg bg-white text-stone-900"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-3 py-1.5 border border-stone-300 bg-white hover:bg-stone-100 text-stone-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-850 hover:bg-emerald-950 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  Guardar Meta
                </button>
              </div>
            </form>
          )}

          {studyPlan.tasks.length === 0 ? (
            <div className="p-6 text-center text-xs text-stone-500 border border-dashed border-stone-300 rounded-xl">
              Ainda não tem metas semanais definidas. Clique em "Adicionar Meta" para planear o seu estudo.
            </div>
          ) : (
            <div className="space-y-2">
              {studyPlan.tasks.map(task => (
                <div
                  key={task.id}
                  onClick={() => toggleTask(task.id)}
                  className={`p-3.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-3 ${
                    task.completed
                      ? 'bg-stone-50 border-stone-200 text-stone-500'
                      : 'bg-white border-stone-200 hover:border-emerald-700'
                  }`}
                >
                  <div className="flex items-center space-x-3 min-w-0">
                    <div
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                        task.completed
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'border-stone-300 bg-white'
                      }`}
                    >
                      {task.completed && <Check className="w-3.5 h-3.5" />}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500">
                        <span className="font-bold text-stone-700">{task.day}</span>
                        <span>·</span>
                        <span className="text-emerald-800 font-semibold">{task.subject}</span>
                        {task.priority === 'Alta' && (
                          <>
                            <span>·</span>
                            <span className="text-rose-700 font-bold">Alta Prioridade</span>
                          </>
                        )}
                      </div>
                      <div className={`font-semibold text-xs sm:text-sm text-stone-900 truncate ${task.completed ? 'line-through text-stone-500' : ''}`}>
                        {task.topic}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 text-xs text-stone-500 font-mono shrink-0">
                    <div className="flex items-center space-x-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{task.durationMinutes}m</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteTask(task.id);
                      }}
                      title="Remover meta"
                      aria-label="Remover meta"
                      className="p-1.5 text-stone-400 hover:text-rose-700 rounded-lg hover:bg-rose-50 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Footer (only in modal mode) */}
      {!embedded && onClose && (
        <div className="shrink-0 bg-stone-50 border-t border-stone-200 px-5 py-3.5 flex justify-between items-center gap-3 text-xs">
          <span className="text-stone-500 hidden sm:inline">
            As alterações são guardadas automaticamente.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto px-5 py-2 bg-emerald-850 hover:bg-emerald-950 text-white rounded-xl font-bold cursor-pointer transition"
          >
            Concluir
          </button>
        </div>
      )}
    </div>
  );
};

interface StudyPlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetCourse: string;
  targetUniversity: string;
  studyPlan?: StudyPlan;
  onSavePlan?: (updated: StudyPlan) => void;
  attempts?: ExamAttemptRecord[];
}

export const StudyPlanModal: React.FC<StudyPlanModalProps> = ({
  isOpen,
  onClose,
  targetCourse,
  targetUniversity,
  studyPlan,
  onSavePlan,
  attempts
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 backdrop-blur-xs p-3 sm:p-4 animate-fade-in">
      <StudyPlanPanel
        targetCourse={targetCourse}
        targetUniversity={targetUniversity}
        studyPlan={studyPlan}
        onSavePlan={onSavePlan}
        onClose={onClose}
        embedded={false}
        attempts={attempts}
      />
    </div>
  );
};
