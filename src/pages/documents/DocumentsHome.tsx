// src/pages/documents/DocumentsHome.tsx
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Shield, Clipboard, AlertTriangle, BarChart3, ArrowLeft } from 'lucide-react';
import { Button } from '../../components/ui/Button';

export function DocumentsHome() {
  const navigate = useNavigate();

  const documentSections = [
    {
      title: 'Company Policy',
      description: 'Access company policies, procedures, and guidelines',
      icon: <Shield className="h-8 w-8 text-primary" />,
      path: '/documents/company-policy',
      color: 'bg-blue-500/10 border-blue-500/20 hover:border-blue-500/50'
    },
    {
      title: 'Procedures & Operational Processes',
      description: 'Processes and procurement guidelines',
      icon: <Clipboard className="h-8 w-8 text-primary" />,
      path: '/documents/po-processes',
      color: 'bg-green-500/10 border-green-500/20 hover:border-green-500/50'
    },
    {
      title: 'COSHH Assessment List',
      description: 'Control of Substances Hazardous to Health documentation',
      icon: <AlertTriangle className="h-8 w-8 text-primary" />,
      path: '/documents/coshh',
      color: 'bg-yellow-500/10 border-yellow-500/20 hover:border-yellow-500/50'
    },
    {
      title: 'Risk Assessment & Method Statements',
      description: 'Safety documentation and risk assessment procedures',
      icon: <BarChart3 className="h-8 w-8 text-primary" />,
      path: '/documents/risk-method-statements',
      color: 'bg-red-500/10 border-red-500/20 hover:border-red-500/50'
    }
  ];

  return (
    <div className="min-h-screen bg-background pt-6 p-4 safe-area">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Go Back Button */}
        <div>
          <Button
            variant="ghost"
            onClick={() => navigate('/home/project/src/pages/auth/LoginPage.tsx')}
            leftIcon={<ArrowLeft size={20} />}
          >
            Go Back
          </Button>
        </div>

        {/* Header */}
        <div className="text-center space-y-4">
          <div className="flex items-center justify-center space-x-3">
            <FileText className="h-12 w-12 text-primary" />
            <h1 className="text-4xl font-bold text-foreground">RSC Documents</h1>
          </div>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
            Access important company documents, policies, and procedures
          </p>
        </div>

        {/* Document Sections Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {documentSections.map((section, index) => (
            <div
              key={index}
              className={`border rounded-lg p-8 transition-all duration-200 cursor-pointer ${section.color}`}
              onClick={() => navigate(section.path)}
            >
              <div className="flex flex-col items-center text-center space-y-4">
                <div className="p-4 bg-background/50 rounded-full">
                  {section.icon}
                </div>
                <h2 className="text-2xl font-semibold text-foreground">
                  {section.title}
                </h2>
                <p className="text-muted-foreground">
                  {section.description}
                </p>
                <Button variant="primary" className="mt-4">
                  Access Documents
                </Button>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="text-center pt-8 border-t border-border">
          <p className="text-sm text-muted-foreground">
            For questions about these documents, please contact your supervisor or HR department.
          </p>
        </div>
      </div>
    </div>
  );
}

export default DocumentsHome;
