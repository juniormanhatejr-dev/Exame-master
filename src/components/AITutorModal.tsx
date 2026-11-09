import React, { useState } from 'react';
import { 
  Sparkles, 
  X, 
  Send, 
  BookOpen, 
  Calculator, 
  CheckCircle2, 
  Lightbulb, 
  HelpCircle,
  ArrowRight,
  GraduationCap,
  MessageSquare
} from 'lucide-react';
import { TutorMessage } from '../types';

interface AITutorModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentTargetCourse?: string;
  studentTargetUniversity?: string;
}

const PRESET_TOPICS = [
  {
    title: 'Monotonia de Função Homográfica',
    query: 'Não consigo compreender o estudo da monotonia de uma função homográfica y = (ax+b)/(cx+d). Como identificar os intervalos?',
    subject: 'Matemática'
  },
  {
    title: 'Logaritmos e Mudança de Base',
    query: 'Como aplicar a mudança de base em equações logarítmicas cobradas na UEM e UP?',
    subject: 'Matemática'
  },
  {
    title: 'Leis de Newton no Plano Inclinado',
    query: 'Qual é o procedimento para decompor forças e calcular a aceleração num plano inclinado com atrito?',
    subject: 'Física'
  },
  {
    title: 'Orações Subordinadas e Sintaxe',
    query: 'Como diferenciar uma oração subordinada integrante de uma oração subordinada adjetiva relativa no exame de Português?',
    subject: 'Português'
  },
  {
    title: 'Estequiometria e Rendimento',
    query: 'Como calcular reagente limitante e pureza numa reação química de vestibular?',
    subject: 'Química'
  }
];

export const AITutorModal: React.FC<AITutorModalProps> = ({
  isOpen,
  onClose,
  studentTargetCourse = 'Engenharia Informática',
  studentTargetUniversity = 'Universidade Eduardo Mondlane'
}) => {
  const [messages, setMessages] = useState<TutorMessage[]>([
    {
      id: 'tut-welcome',
      sender: 'tutor',
      text: 'Olá! Sou o Tutor IA (Pastor Pedagógico) do Exame Master. Estou aqui para guiá-lo passo a passo nos conteúdos e exames de admissão de Moçambique. O que você gostaria de esclarecer hoje?',
      timestamp: 'Agora'
    }
  ]);

  const [inputQuery, setInputQuery] = useState('');
  const [isThinking, setIsThinking] = useState(false);

  if (!isOpen) return null;

  const generatePedagogicalResponse = (userQuestion: string): TutorMessage => {
    const qLower = userQuestion.toLowerCase();

    if (qLower.includes('homogr') || qLower.includes('monotonia') || qLower.includes('função')) {
      return {
        id: `tut-${Date.now()}`,
        sender: 'tutor',
        text: 'Excelente questão de exame! O estudo da monotonia de uma função homográfica f(x) = (ax + b) / (cx + d) depende do sinal do determinante dos coeficientes.',
        topic: 'Matemática · Análise de Funções Homográficas',
        stepByStep: [
          'Passo 1 (Domínio): A função não está definida quando o denominador se anula. Logo, o domínio é D = ℝ \\ {-d/c}.',
          'Passo 2 (Cálculo da Derivada): Utilizando a regra do quociente, f\'(x) = (ad - bc) / (cx + d)². Note que o denominador (cx + d)² é sempre estritamente positivo para todo x no domínio.',
          'Passo 3 (Análise do Sinal): O sinal de f\'(x) é determinado exclusivamente pelo numerador: Δ = ad - bc.',
          'Passo 4 (Conclusão): Se ad - bc > 0, f\'(x) > 0, logo f é estritamente crescente em ]-∞, -d/c[ e em ]-d/c, +∞[. Se ad - bc < 0, f é estritamente decrescente nesses dois intervalos.',
          'Passo 5 (Atenção ao Edital): Nunca una os dois intervalos com o símbolo de união (∪) na resposta da monotonia; mencione-os separadamente conforme exigido pela comissão de exames da UEM.'
        ],
        formula: 'f(x) = (ax + b)/(cx + d) ⟹ f\'(x) = (a·d - b·c) / (c·x + d)²',
        exampleQuestion: 'Exemplo para treinar: Seja f(x) = (2x - 3)/(x + 1). Como a·d - b·c = 2(1) - (-3)(1) = 5 > 0, a função é estritamente crescente em ]-∞, -1[ e em ]-1, +∞[.',
        timestamp: 'Agora'
      };
    } else if (qLower.includes('logarit') || qLower.includes('base')) {
      return {
        id: `tut-${Date.now()}`,
        sender: 'tutor',
        text: 'A mudança de base é essencial nas questões de admissão quando temos bases diferentes na mesma equação ou expressão.',
        topic: 'Matemática · Logaritmos e Propriedades Operatórias',
        stepByStep: [
          'Passo 1 (Fórmula da Mudança): Para converter log_b(a) para uma nova base c conveniente: log_b(a) = log_c(a) / log_c(b).',
          'Passo 2 (Escolha da Base): Nos exames da UEM/UP, costuma ser mais fácil converter todas as bases para o menor número primo comum (como base 2, 3 ou base 10).',
          'Passo 3 (Condição de Existência): Lembre-se sempre de garantir antes da resolução que o logaritmando seja > 0 e a base seja > 0 e ≠ 1.'
        ],
        formula: 'log_b(a) = log_c(a) / log_c(b)  e  log_b(a) = 1 / log_a(b)',
        exampleQuestion: 'Exemplo: Se log_2(x) + log_4(x) = 3, mude a base de log_4(x) para 2: log_4(x) = log_2(x)/log_2(4) = (1/2)log_2(x). Assim, (3/2)log_2(x) = 3 ⟹ log_2(x) = 2 ⟹ x = 4.',
        timestamp: 'Agora'
      };
    } else if (qLower.includes('newton') || qLower.includes('plano') || qLower.includes('força') || qLower.includes('física')) {
      return {
        id: `tut-${Date.now()}`,
        sender: 'tutor',
        text: 'No plano inclinado, a chave para acertar a questão é decompor o peso no sistema de eixos alinhado à rampa.',
        topic: 'Física · Dinâmica e Leis de Newton',
        stepByStep: [
          'Passo 1 (Eixo Paralelo): A componente do peso ao longo da descida é P_x = m·g·sen(θ).',
          'Passo 2 (Eixo Perpendicular): A componente normal à superfície é P_y = m·g·cos(θ). Em equilíbrio nesse eixo, a força normal vale N = m·g·cos(θ).',
          'Passo 3 (Força de Atrito): Se houver atrito com coeficiente μ, F_at = μ·N = μ·m·g·cos(θ).',
          'Passo 4 (2ª Lei de Newton): F_resultante = m·a ⟹ m·g·sen(θ) - F_at = m·a.'
        ],
        formula: 'a = g·(sen θ - μ·cos θ)',
        exampleQuestion: 'Aplicação: Se θ = 30° e μ = 0, a aceleração de descida pura sem atrito é a = g·sen(30°) = 10 · 0.5 = 5 m/s².',
        timestamp: 'Agora'
      };
    } else if (qLower.includes('oração') || qLower.includes('português') || qLower.includes('sintaxe')) {
      return {
        id: `tut-${Date.now()}`,
        sender: 'tutor',
        text: 'Nas provas de Português da UP, UEM e UJC, a distinção entre orações subordinadas substantivas e adjetivas é frequente.',
        topic: 'Língua Portuguesa · Sintaxe do Período Composto',
        stepByStep: [
          'Passo 1 (Substantiva Integrante): É introduzida pela conjunção integrante "que" ou "se". Teste de ouro: substitua a oração inteira pelo pronome "isso". Se fizer sentido ("Ele disse isso"), é subordinada substantiva!',
          'Passo 2 (Adjetiva Relativa): É introduzida pelo pronome relativo "que" (= o qual, a qual, os quais, as quais) e refere-se a um substantivo antecedente. Ex: "O livro [que li] é excelente".',
          'Passo 3 (Classificação Fina): As substantivas podem ser subjetivas (fazem papel de sujeito), objetivas diretas, completivas nominais ou predicativas.'
        ],
        formula: 'Oração Substantiva = substituível por "ISSO" | Oração Adjetiva = "que" substituível por "o qual / a qual"',
        exampleQuestion: 'Exemplo: "Quero [que você estude]" ⟹ "Quero [isso]" (Subordinada Substantiva Objetiva Direta).',
        timestamp: 'Agora'
      };
    } else {
      return {
        id: `tut-${Date.now()}`,
        sender: 'tutor',
        text: `Com base nos editais das universidades moçambicanas para o curso de ${studentTargetCourse} na ${studentTargetUniversity}, aqui está a análise pedagógica:`,
        topic: 'Orientação Acadêmica Pré-Universitária',
        stepByStep: [
          'Passo 1 (Conceito Chave): Identifique os dados fornecidos pelo enunciado e as condições de admissibilidade.',
          'Passo 2 (Fórmula ou Regra): Aplique a propriedade canônica da matéria conforme a matriz de exames.',
          'Passo 3 (Verificação de Distratores): As bancas costumam colocar opções com erros de sinais ou unidades de medida invertidas. Sempre confirme os cálculos intermediários.'
        ],
        formula: 'Metodologia Exame Master: Compreensão do Conceito ⟶ Aplicação Passo a Passo ⟶ Verificação das Opções',
        exampleQuestion: 'Dica do Tutor: Pratique pelo menos 3 questões semelhantes na biblioteca oficial de exames anteriores para fixar esta matéria.',
        timestamp: 'Agora'
      };
    }
  };

  const handleSend = (textToSend?: string) => {
    const text = textToSend || inputQuery;
    if (!text.trim()) return;

    const userMsg: TutorMessage = {
      id: `usr-${Date.now()}`,
      sender: 'user',
      text: text.trim(),
      timestamp: 'Agora'
    };

    setMessages(prev => [...prev, userMsg]);
    setInputQuery('');
    setIsThinking(true);

    setTimeout(() => {
      const response = generatePedagogicalResponse(text);
      setMessages(prev => [...prev, response]);
      setIsThinking(false);
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 backdrop-blur-sm p-2 sm:p-4 animate-fade-in">
      <div className="bg-white rounded-2xl max-w-2xl w-full border border-stone-200 shadow-2xl my-auto overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="bg-emerald-950 text-white p-5 relative shrink-0">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 text-emerald-300 hover:text-white p-1 rounded-lg hover:bg-emerald-900 transition"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center space-x-2 text-xs text-amber-300 font-mono tracking-wider uppercase mb-1">
            <Sparkles className="w-4 h-4" />
            <span>Pastor IA · Tutor Inteligente Exame Master</span>
          </div>

          <h2 className="text-xl sm:text-2xl font-serif font-bold text-white tracking-tight">
            Assistente Pedagógico para Exames de Admissão
          </h2>
          <p className="text-xs text-emerald-200/90 mt-0.5">
            Explicações com raciocínio passo a passo, fórmulas e exemplos práticos para UEM, UP, UniLúrio, UniZambeze, UniPúnguè, UniRovuma e UJC.
          </p>
        </div>

        {/* Preset Topic Chips */}
        <div className="bg-stone-50 border-b border-stone-200 px-5 py-3 overflow-x-auto flex items-center space-x-2 shrink-0 no-scrollbar">
          <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider shrink-0 flex items-center space-x-1">
            <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
            <span>Dúvidas Frequentes:</span>
          </span>
          {PRESET_TOPICS.map((preset, idx) => (
            <button
              key={idx}
              onClick={() => handleSend(preset.query)}
              className="px-3 py-1 bg-white hover:bg-emerald-50 text-black border border-stone-200 hover:border-emerald-700 rounded-full text-xs font-medium whitespace-nowrap transition shadow-2xs shrink-0 cursor-pointer"
            >
              {preset.title}
            </button>
          ))}
        </div>

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map(msg => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div className="text-[10px] text-stone-400 mb-1 px-1">
                {msg.sender === 'user' ? 'Você' : 'Pastor IA (Tutor Inteligente)'} · {msg.timestamp}
              </div>

              <div
                className={`p-4 rounded-2xl max-w-[92%] sm:max-w-[85%] text-xs sm:text-sm leading-relaxed ${
                  msg.sender === 'user'
                    ? 'bg-emerald-850 text-white rounded-tr-xs shadow-xs'
                    : 'bg-stone-50 text-black border border-stone-200 rounded-tl-xs shadow-2xs space-y-3'
                }`}
              >
                {msg.topic && (
                  <div className="font-serif font-bold text-xs text-emerald-950 uppercase tracking-wider pb-1 border-b border-stone-200">
                    {msg.topic}
                  </div>
                )}

                <p className="font-normal">{msg.text}</p>

                {msg.formula && (
                  <div className="p-3 bg-white border border-stone-200 rounded-xl font-mono text-xs text-emerald-950 shadow-2xs">
                    <span className="text-[10px] text-stone-500 uppercase tracking-wider font-bold block mb-1">
                      Fórmula / Relação Fundamental:
                    </span>
                    {msg.formula}
                  </div>
                )}

                {msg.stepByStep && msg.stepByStep.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <span className="text-[11px] font-bold text-stone-700 uppercase tracking-wider block">
                      Procedimento de Resolução Passo a Passo:
                    </span>
                    <div className="space-y-1">
                      {msg.stepByStep.map((step, idx) => (
                        <div key={idx} className="p-2 bg-white rounded-lg border border-stone-150 text-xs">
                          {step}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {msg.exampleQuestion && (
                  <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl text-xs text-amber-950">
                    <strong className="block font-serif text-stone-900 mb-0.5">Exemplo Prático Semelhante:</strong>
                    <span>{msg.exampleQuestion}</span>
                  </div>
                )}
              </div>
            </div>
          ))}

          {isThinking && (
            <div className="flex items-center space-x-2 text-xs text-stone-500 py-2">
              <Sparkles className="w-4 h-4 animate-spin text-emerald-700" />
              <span>O Tutor IA está elaborando a resposta pedagógica passo a passo...</span>
            </div>
          )}
        </div>

        {/* Input Bar */}
        <div className="shrink-0 bg-white border-t border-stone-200 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center space-x-2"
          >
            <input
              type="text"
              value={inputQuery}
              onChange={(e) => setInputQuery(e.target.value)}
              placeholder="Escreva a sua dúvida (ex: monotonia de função, limite, plano inclinado, orações)..."
              className="flex-1 text-xs sm:text-sm p-3 border border-stone-300 rounded-xl bg-white text-black focus:outline-hidden focus:border-emerald-800"
            />
            <button
              type="submit"
              disabled={!inputQuery.trim() || isThinking}
              className="px-5 py-3 bg-emerald-850 hover:bg-emerald-950 disabled:opacity-40 text-white rounded-xl font-bold text-xs flex items-center space-x-1.5 transition cursor-pointer shadow-xs shrink-0"
            >
              <span>Perguntar</span>
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
          <div className="text-[10px] text-stone-500 mt-2 text-center">
            O Tutor IA auxilia na compreensão dos conceitos e procedimentos oficiais dos exames de admissão de Moçambique.
          </div>
        </div>

      </div>
    </div>
  );
};
