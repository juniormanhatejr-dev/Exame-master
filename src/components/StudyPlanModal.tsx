import React, { useState } from 'react';
import { 
  Calendar, 
  Clock, 
  CheckCircle2, 
  PlusCircle, 
  X, 
  Target, 
  Sparkles, 
  TrendingUp,
  AlertTriangle,
  BookOpen
} from 'lucide-react';
import { StudyPlan, StudyTask } from '../types';
import { INITIAL_STUDY_PLAN } from '../data/mockData';

interface StudyPlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetCourse: string;
  targetUniversity: string;
}

export const StudyPlanModal: React.FC<StudyPlanModalProps> = ({
  isOpen,
  onClose,
  targetCourse,
  targetUniversity
}) => {
  const [studyPlan, setStudyPlan] = useState<StudyPlan>(() => {
    try {
      const saved = localStorage.getItem('em_user_study_plan');
      return saved ? JSON.parse(saved) : INITIAL_STUDY_PLAN;
    } catch {
      return INITIAL_STUDY_PLAN;
    }
  });

  const [newTaskDay, setNewTaskDay] = useState('Segunda-feira');
  const [newTaskSubject, setNewTaskSubject] = useState('Matemática');
  const [newTaskTopic, setNewTaskTopic] = useState('');
  const [newTaskDuration, setNewTaskDuration] = useState(60);
  const [newTaskPriority, setNewTaskPriority] = useState<'Alta' | 'Média' | 'Normal'>('Alta');
  const [showAddForm, setShowAddForm] = useState(false);

  if (!isOpen) return null;

  const savePlan = (updated: StudyPlan) => {
    setStudyPlan(updated);
    try {
      localStorage.setItem('em_user_study_plan', JSON.stringify(updated));
    } catch (e) {
      console.error(e);
    }
  };

  const toggleTask = (taskId: string) => {
    const updatedTasks = studyPlan.tasks.map(t => 
      t.id === taskId ? { ...t, completed: !t.completed } : t
    );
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 backdrop-blur-sm p-2 sm:p-4 animate-fade-in">
      <div className="bg-white rounded-2xl max-w-2xl w-full border border-stone-200 shadow-2xl my-auto overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="bg-emerald-950 text-white p-5 sm:p-6 relative shrink-0">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 text-emerald-300 hover:text-white p-1 rounded-lg hover:bg-emerald-900 transition"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center space-x-2 text-xs text-amber-300 font-mono tracking-wider uppercase mb-1">
            <Calendar className="w-4 h-4" />
            <span>Módulo de Organização · Plano de Estudos Pré-Universitário</span>
          </div>

          <h2 className="text-xl sm:text-2xl font-serif font-bold text-white tracking-tight">
            Cronograma e Metas de Preparação
          </h2>
          <p className="text-xs text-emerald-200/90 mt-1">
            Foco no exame de {targetCourse} na {targetUniversity}.
          </p>
        </div>

        {/* Stats and Countdown Bar */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4 bg-stone-50 border-b border-stone-200 p-4 shrink-0 text-center">
          <div className="bg-white p-3 rounded-xl border border-stone-200 shadow-2xs">
            <div className="text-[11px] text-stone-500 font-semibold uppercase tracking-wider">Contagem Regressiva</div>
            <div className="text-xl sm:text-2xl font-serif font-bold text-emerald-900">{studyPlan.daysRemaining} dias</div>
            <div className="text-[10px] text-stone-500">até o início das provas</div>
          </div>

          <div className="bg-white p-3 rounded-xl border border-stone-200 shadow-2xs">
            <div className="text-[11px] text-stone-500 font-semibold uppercase tracking-wider">Meta Semanal</div>
            <div className="text-xl sm:text-2xl font-serif font-bold text-amber-900">{studyPlan.weeklyTargetHours}h</div>
            <div className="text-[10px] text-stone-500">estudo focado por semana</div>
          </div>

          <div className="bg-white p-3 rounded-xl border border-stone-200 shadow-2xs">
            <div className="text-[11px] text-stone-500 font-semibold uppercase tracking-wider">Cumprimento</div>
            <div className="text-xl sm:text-2xl font-serif font-bold text-emerald-700">{progressPct}%</div>
            <div className="text-[10px] text-stone-500">{completedCount} de {studyPlan.tasks.length} metas feitas</div>
          </div>
        </div>

        {/* Scrollable Tasks Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          
          {/* Matérias em Destaque Box */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1">
              <span className="font-bold text-emerald-950 flex items-center space-x-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-800" />
                <span>Matérias Dominadas (Alto Rendimento)</span>
              </span>
              <p className="text-stone-700">Funções Reais (85%), Logaritmos (78%), Interpretação Textual (80%).</p>
            </div>

            <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl space-y-1">
              <span className="font-bold text-amber-950 flex items-center space-x-1">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-800" />
                <span>Matérias com Necessidade de Atenção</span>
              </span>
              <p className="text-stone-700">Trigonometria (45%), Cinemática e Leis de Newton (52%).</p>
            </div>
          </div>

          {/* Tasks List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between pt-2">
              <h3 className="font-serif font-bold text-sm sm:text-base text-black">
                Roteiro Semanal de Atividades
              </h3>
              <button
                onClick={() => setShowAddForm(prev => !prev)}
                className="text-xs text-emerald-850 hover:text-emerald-950 font-bold flex items-center space-x-1 cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>{showAddForm ? 'Fechar Formulário' : '+ Adicionar Meta'}</span>
              </button>
            </div>

            {/* Add Task Form */}
            {showAddForm && (
              <form onSubmit={handleAddTask} className="p-4 bg-stone-50 border border-stone-200 rounded-xl space-y-3 animate-fade-in">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="space-y-1 text-xs">
                    <label className="font-bold text-black">Dia da Semana</label>
                    <select
                      value={newTaskDay}
                      onChange={(e) => setNewTaskDay(e.target.value)}
                      className="w-full p-2 border border-stone-300 rounded-lg bg-white text-black"
                    >
                      {['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'].map(d => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1 text-xs">
                    <label className="font-bold text-black">Disciplina</label>
                    <select
                      value={newTaskSubject}
                      onChange={(e) => setNewTaskSubject(e.target.value)}
                      className="w-full p-2 border border-stone-300 rounded-lg bg-white text-black"
                    >
                      {['Matemática', 'Física', 'Português', 'Química', 'Biologia', 'História', 'Geografia', 'Simulado'].map(s => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1 text-xs">
                    <label className="font-bold text-black">Duração (minutos)</label>
                    <input
                      type="number"
                      min="15"
                      max="240"
                      value={newTaskDuration}
                      onChange={(e) => setNewTaskDuration(Number(e.target.value))}
                      className="w-full p-2 border border-stone-300 rounded-lg bg-white text-black"
                    />
                  </div>
                </div>

                <div className="space-y-1 text-xs">
                  <label className="font-bold text-black">Assunto / Matéria a Estudar *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Resolver 10 exercícios de Trigonometria da UEM 2024"
                    value={newTaskTopic}
                    onChange={(e) => setNewTaskTopic(e.target.value)}
                    className="w-full p-2 border border-stone-300 rounded-lg bg-white text-black"
                  />
                </div>

                <div className="flex justify-end space-x-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="px-3 py-1.5 border border-stone-300 text-black rounded-lg text-xs"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg text-xs font-bold"
                  >
                    Salvar Meta
                  </button>
                </div>
              </form>
            )}

            {/* List */}
            <div className="space-y-2">
              {studyPlan.tasks.map(task => (
                <div
                  key={task.id}
                  onClick={() => toggleTask(task.id)}
                  className={`p-3.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-3 ${
                    task.completed
                      ? 'bg-emerald-50/50 border-emerald-300 text-stone-500'
                      : 'bg-white border-stone-200 hover:border-emerald-600 shadow-2xs'
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <div className={`w-5 h-5 rounded-md border flex items-center justify-center transition ${
                      task.completed ? 'bg-emerald-800 border-emerald-900 text-white' : 'border-stone-300 bg-white'
                    }`}>
                      {task.completed && <CheckCircle2 className="w-4 h-4" />}
                    </div>

                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="text-[10px] uppercase font-bold text-stone-500">{task.day}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 font-semibold">{task.subject}</span>
                        {task.priority === 'Alta' && (
                          <span className="text-[9px] px-1 py-0.5 rounded bg-rose-100 text-rose-800 font-bold uppercase">Urgente</span>
                        )}
                      </div>
                      <div className={`font-serif font-bold text-xs sm:text-sm text-black ${task.completed ? 'line-through opacity-70' : ''}`}>
                        {task.topic}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center space-x-1 text-xs text-stone-500 font-mono shrink-0">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{task.durationMinutes}m</span>
                  </div>
                </div>
              ))}
            </div>

          </div>

        </div>

        {/* Footer */}
        <div className="shrink-0 bg-white border-t border-stone-200 p-4 flex justify-between items-center text-xs">
          <span className="text-stone-500">
            O plano recalcula as prioridades conforme o seu progresso nos simulados.
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-emerald-850 hover:bg-emerald-950 text-white rounded-xl font-bold cursor-pointer transition shadow-xs"
          >
            Concluir & Praticar
          </button>
        </div>

      </div>
    </div>
  );
};
